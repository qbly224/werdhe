-- Migration 032 : envois du matin garantis, et réveil du serveur seulement si personne n'est venu.
--   1. taches_quotidiennes : une ligne par tâche et par jour. Empêche les doublons et permet le rattrapage au réveil.
--      La ligne « matin » indique que tout est passé ; « reveil », que Supabase a dû réveiller le serveur.
--   2. reveil_matin() : si « matin » manque, une seule visite de l'API. Sinon, rien.
--   3. Trois passages (8 h 35, 8 h 50, 9 h 20 UTC) : les deux derniers ne servent que si le premier réveil a échoué.
--
-- Extensions Supabase pg_cron (planification) et pg_net (requête web). Aucun secret : l'adresse appelée est publique.
-- Additive et rejouable. À appliquer AVANT de déployer le code qui l'utilise, et le MÊME JOUR. Annulation en bas.

CREATE TABLE IF NOT EXISTS public.taches_quotidiennes (
  jour          DATE NOT NULL,
  nom           VARCHAR(40) NOT NULL,
  commencee_le  TIMESTAMP NOT NULL DEFAULT NOW(),
  terminee_le   TIMESTAMP,
  PRIMARY KEY (jour, nom)
);
ALTER TABLE public.taches_quotidiennes ENABLE ROW LEVEL SECURITY;

-- Jour de la mise en place : les tâches dont l'heure est passée sont déjà parties avec l'ancien code.
INSERT INTO public.taches_quotidiennes (jour, nom, terminee_le)
SELECT (NOW() AT TIME ZONE 'UTC')::date, v.nom, NOW()
  FROM (VALUES ('nettoyage_journaux', TIME '02:00'), ('loyers_impayes', '07:00'), ('rappels_loyer', '08:00'),
               ('acces_offerts', '08:05'), ('abonnements_expiration', '08:15'), ('rapport_mensuel', '08:15'),
               ('fins_de_bail', '08:20'), ('departs_j5', '08:25'), ('abonnements_impayes', '08:30'), ('accuses_preavis', '08:30')) AS v(nom, heure)
 WHERE v.heure <= (NOW() AT TIME ZONE 'UTC')::time
   AND NOT EXISTS (SELECT 1 FROM public.taches_quotidiennes)
ON CONFLICT DO NOTHING;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.reveil_matin()
RETURNS TEXT LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_jour DATE := (NOW() AT TIME ZONE 'UTC')::date;
BEGIN
  IF EXISTS (SELECT 1 FROM public.taches_quotidiennes WHERE jour = v_jour AND nom = 'matin') THEN
    RETURN 'inutile';
  END IF;
  -- Le serveur met jusqu'à une minute à se réveiller : délai large.
  PERFORM net.http_get(url := 'https://api.werdhe.com/health', timeout_milliseconds := 90000);
  INSERT INTO public.taches_quotidiennes (jour, nom) VALUES (v_jour, 'reveil') ON CONFLICT DO NOTHING;
  RETURN 'reveil';
END;
$$;

REVOKE ALL ON FUNCTION public.reveil_matin() FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.reveil_matin() FROM anon;
    REVOKE ALL ON TABLE public.taches_quotidiennes FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.reveil_matin() FROM authenticated;
    REVOKE ALL ON TABLE public.taches_quotidiennes FROM authenticated;
  END IF;
END $$;

-- Même nom = remplacement : rejouer la migration ne crée pas de doublon.
SELECT cron.schedule('werdhe-reveil-matin-1', '35 8 * * *', 'SELECT public.reveil_matin()');
SELECT cron.schedule('werdhe-reveil-matin-2', '50 8 * * *', 'SELECT public.reveil_matin()');
SELECT cron.schedule('werdhe-reveil-matin-3', '20 9 * * *', 'SELECT public.reveil_matin()');

-- Annulation :
-- SELECT cron.unschedule('werdhe-reveil-matin-1'), cron.unschedule('werdhe-reveil-matin-2'), cron.unschedule('werdhe-reveil-matin-3');
-- DROP FUNCTION IF EXISTS public.reveil_matin();
-- DROP TABLE IF EXISTS public.taches_quotidiennes;
