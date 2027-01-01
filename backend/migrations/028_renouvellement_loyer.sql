-- Migration 028 : renouvellement de bail.
--   1. La contre-proposition écrit le statut « contre_propose », que la contrainte refusait.
--   2. Le nouveau loyer s'applique à sa date d'effet, pas le jour de l'accord :
--        date_effet        : début de la prolongation (ou date d'effet de l'avenant signé)
--        loyer_applique_le : moment où le loyer de la location a été mis à jour (NULL = à venir)
--   3. Le garde-fou sur le montant des déclarations de paiement additionne les loyers mois par mois
--      (avant : loyer actuel x nombre de mois). Sans renouvellement, le résultat est identique.
--
-- Additive et rejouable. À appliquer AVANT de déployer le code qui l'utilise. Annulation en bas (commentée).

ALTER TABLE public.renouvellements_bail DROP CONSTRAINT IF EXISTS renouvellements_bail_statut_check;
ALTER TABLE public.renouvellements_bail ADD CONSTRAINT renouvellements_bail_statut_check
  CHECK (statut IN ('en_attente', 'accepte', 'refuse', 'expire', 'contre_propose'));

ALTER TABLE public.renouvellements_bail ADD COLUMN IF NOT EXISTS date_effet DATE;
ALTER TABLE public.renouvellements_bail ADD COLUMN IF NOT EXISTS loyer_applique_le TIMESTAMP;

-- Renouvellements déjà acceptés : leur loyer a été appliqué le jour de l'accord (ancien comportement).
UPDATE public.renouvellements_bail
   SET date_effet = COALESCE(date_effet, updated_at::date),
       loyer_applique_le = updated_at
 WHERE statut = 'accepte' AND loyer_applique_le IS NULL AND date_effet IS NULL;

CREATE INDEX IF NOT EXISTS idx_renouvellements_loyer_a_venir
  ON public.renouvellements_bail (date_effet) WHERE statut = 'accepte' AND loyer_applique_le IS NULL;

-- Loyer d'un mois donné : même règle que backend/src/services/loyerBail.js. Le nouveau loyer vaut dès le mois de
-- la date d'effet si elle tombe au plus tard le 5 (jour d'échéance), sinon à partir du mois suivant.
CREATE OR REPLACE FUNCTION public.loyer_du_mois(p_reservation UUID, p_mois DATE)
RETURNS NUMERIC LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH revisions AS (
    SELECT rn.nouveau_prix, rn.loyer_avant, rn.date_effet, rn.updated_at,
           date_trunc('month', rn.date_effet + CASE WHEN EXTRACT(DAY FROM rn.date_effet) <= 5 THEN INTERVAL '0' ELSE INTERVAL '1 month' END)::date AS premier_mois
      FROM public.renouvellements_bail rn
     WHERE rn.reservation_id = p_reservation AND rn.statut = 'accepte' AND rn.nouveau_prix IS NOT NULL AND rn.date_effet IS NOT NULL
  )
  SELECT COALESCE(
    (SELECT nouveau_prix FROM revisions WHERE premier_mois <= date_trunc('month', p_mois)::date ORDER BY date_effet DESC, updated_at DESC LIMIT 1),
    (SELECT loyer_avant FROM revisions ORDER BY date_effet, updated_at LIMIT 1),
    (SELECT montant_total FROM public.reservations WHERE id = p_reservation)
  );
$$;
-- Réservée au serveur : pas d'appel possible par l'API publique de Supabase.
REVOKE ALL ON FUNCTION public.loyer_du_mois(UUID, DATE) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON FUNCTION public.loyer_du_mois(UUID, DATE) FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON FUNCTION public.loyer_du_mois(UUID, DATE) FROM authenticated; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.paiements_garde_declaration()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_loc UUID; v_prop UUID; v_loyer NUMERIC;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.mode_paiement::text <> 'mobile_money_declare' THEN RETURN NEW; END IF;
    IF NEW.statut::text <> 'declare' THEN
      RAISE EXCEPTION 'Une déclaration de paiement naît au statut declare' USING ERRCODE = 'check_violation';
    END IF;
    SELECT r.locataire_id, l.proprietaire_id INTO v_loc, v_prop
      FROM reservations r JOIN logements l ON l.id = r.logement_id WHERE r.id = NEW.reservation_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Bail introuvable pour cette déclaration' USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF NEW.locataire_id IS DISTINCT FROM v_loc OR NEW.proprietaire_id IS DISTINCT FROM v_prop THEN
      RAISE EXCEPTION 'La déclaration doit porter sur le bail du locataire et le bien du propriétaire concernés' USING ERRCODE = 'check_violation';
    END IF;
    -- Somme des loyers des mois couverts : un renouvellement peut changer le loyer en cours de période.
    SELECT SUM(public.loyer_du_mois(NEW.reservation_id, (NEW.periode_debut + (i || ' months')::interval)::date)) INTO v_loyer
      FROM generate_series(0, NEW.nb_mois - 1) AS i;
    IF NEW.montant IS DISTINCT FROM v_loyer THEN
      RAISE EXCEPTION 'Montant incohérent : il doit valoir la somme des loyers des mois couverts' USING ERRCODE = 'check_violation';
    END IF;
    NEW.declare_le := COALESCE(NEW.declare_le, NOW());
    NEW.decide_le := NULL;
    NEW.quittance_envoyee_le := NULL;
    RETURN NEW;
  END IF;
  IF OLD.mode_paiement::text <> 'mobile_money_declare' AND NEW.mode_paiement::text <> 'mobile_money_declare' THEN
    RETURN NEW;
  END IF;
  IF OLD.mode_paiement IS DISTINCT FROM NEW.mode_paiement THEN
    RAISE EXCEPTION 'La méthode d''un paiement ne change pas' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.reservation_id IS DISTINCT FROM OLD.reservation_id OR NEW.locataire_id IS DISTINCT FROM OLD.locataire_id
     OR NEW.proprietaire_id IS DISTINCT FROM OLD.proprietaire_id OR NEW.montant IS DISTINCT FROM OLD.montant
     OR NEW.operateur IS DISTINCT FROM OLD.operateur OR NEW.code_transaction IS DISTINCT FROM OLD.code_transaction
     OR NEW.capture_url IS DISTINCT FROM OLD.capture_url OR NEW.nb_mois IS DISTINCT FROM OLD.nb_mois
     OR NEW.periode_debut IS DISTINCT FROM OLD.periode_debut OR NEW.declare_le IS DISTINCT FROM OLD.declare_le THEN
    RAISE EXCEPTION 'Une déclaration envoyée ne peut plus être modifiée' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.statut IS DISTINCT FROM OLD.statut THEN
    IF NOT (
      (OLD.statut = 'declare'  AND NEW.statut IN ('confirme', 'conteste'))
      OR (OLD.statut = 'conteste' AND NEW.statut IN ('declare', 'confirme'))
      OR (OLD.statut = 'confirme' AND NEW.statut = 'declare' AND OLD.quittance_envoyee_le IS NULL)
    ) THEN
      RAISE EXCEPTION 'Transition de statut interdite : % -> %', OLD.statut, NEW.statut USING ERRCODE = 'check_violation';
    END IF;
    NEW.decide_le := CASE WHEN NEW.statut = 'declare' THEN NULL ELSE NOW() END;
  END IF;
  IF OLD.quittance_envoyee_le IS NOT NULL AND NEW.quittance_envoyee_le IS NULL THEN
    RAISE EXCEPTION 'La quittance est déjà partie : cette confirmation est définitive' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.quittance_envoyee_le IS NOT NULL AND NEW.statut::text <> 'confirme' THEN
    RAISE EXCEPTION 'Une quittance ne part que pour un paiement confirmé' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

-- Annulation (remettre d'abord la fonction paiements_garde_declaration de la migration 021) :
-- DROP FUNCTION IF EXISTS public.loyer_du_mois(UUID, DATE);
-- DROP INDEX IF EXISTS public.idx_renouvellements_loyer_a_venir;
-- ALTER TABLE public.renouvellements_bail DROP COLUMN IF EXISTS loyer_applique_le, DROP COLUMN IF EXISTS date_effet;
