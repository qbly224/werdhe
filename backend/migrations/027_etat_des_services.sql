-- Migration 027 : historique de l'état des services (suivi global, vue « État des services » de l'admin).
-- Une ligne est ajoutée :
--   * à chaque démarrage du serveur (type « demarrage » : réveil après sommeil, déploiement ou plantage) ;
--   * à chaque changement d'état global (type « etat » : ok → degrade → panne, et retour à la normale).
-- Les contrôles réguliers sans changement n'écrivent rien : la table reste petite.
--
-- Additive et rejouable : une seule nouvelle table. Annulation en bas du fichier (commentée).

CREATE TABLE IF NOT EXISTS sante_evenements (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cree_le   TIMESTAMP NOT NULL DEFAULT NOW(),
  type      VARCHAR(10) NOT NULL CHECK (type IN ('demarrage', 'etat')),
  statut    VARCHAR(10) CHECK (statut IS NULL OR statut IN ('ok', 'degrade', 'panne')),
  details   JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_sante_evenements_date ON sante_evenements (cree_le DESC);

-- Même modèle de sécurité que les autres tables : RLS activée sans politique (le backend se connecte
-- en « postgres » et contourne la RLS ; les droits sont vérifiés côté serveur).
ALTER TABLE sante_evenements ENABLE ROW LEVEL SECURITY;

-- ─── Annulation ─────────────────────────────────────────────────────────
-- DROP TABLE IF EXISTS sante_evenements;
