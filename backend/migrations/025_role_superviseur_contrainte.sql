-- Migration 025 : autoriser le rôle « superviseur » dans la contrainte users_role_check.
-- La migration 024 supposait qu'aucune contrainte ne limitait users.role ; en production la contrainte
-- users_role_check n'autorise que locataire / proprietaire / les_deux / admin. Sans cette correction,
-- la création d'un superviseur depuis l'espace admin échoue.
--
-- Élargit simplement la liste des valeurs permises ; aucune ligne existante n'est modifiée.
-- Rejouable. Annulation en bas du fichier (commentée ; à n'exécuter qu'après avoir supprimé ou
-- reclassé les comptes superviseur).

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role::text = ANY (ARRAY['locataire', 'proprietaire', 'les_deux', 'admin', 'superviseur']::text[]));

-- ─── Annulation ─────────────────────────────────────────────────────────
-- ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
-- ALTER TABLE users ADD CONSTRAINT users_role_check
--   CHECK (role::text = ANY (ARRAY['locataire', 'proprietaire', 'les_deux', 'admin']::text[]));
