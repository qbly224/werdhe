-- Migration 024 : rôle « superviseur » (consultation seule de l'espace admin).
-- Un superviseur voit une partie de l'espace admin SANS pouvoir rien modifier. Ce que
-- l'administrateur lui ouvre est réglé compte par compte via cette table.
--   voir_coordonnees : e-mails et téléphones complets (sinon masqués : ab***@gmail.com)
--   voir_revenus     : montants, revenus, paiements, onglet Revenus (sinon masqués)
--   voir_documents   : documents / contrats / pièces d'identité (sinon fermés)
-- Les messages privés ne sont jamais exposés, quelles que soient les permissions.
--
-- Additive et rejouable : une seule nouvelle table. users.role n'a pas de contrainte CHECK
-- (la valeur 'superviseur' est donc acceptée telle quelle).
-- Annulation en bas du fichier (commentée).

CREATE TABLE IF NOT EXISTS permissions_superviseur (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  voir_coordonnees BOOLEAN NOT NULL DEFAULT FALSE,
  voir_revenus     BOOLEAN NOT NULL DEFAULT FALSE,
  voir_documents   BOOLEAN NOT NULL DEFAULT FALSE,
  cree_par         UUID REFERENCES users(id) ON DELETE SET NULL,
  cree_le          TIMESTAMP NOT NULL DEFAULT NOW(),
  modifie_le       TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Même modèle de sécurité que les autres tables : RLS activée sans politique (le backend se
-- connecte en « postgres » et contourne la RLS ; les droits sont vérifiés côté serveur).
ALTER TABLE permissions_superviseur ENABLE ROW LEVEL SECURITY;

-- ─── Annulation ─────────────────────────────────────────────────────────
-- DROP TABLE IF EXISTS permissions_superviseur;
-- (les comptes superviseurs éventuels : UPDATE users SET suspendu = TRUE WHERE role = 'superviseur';)
