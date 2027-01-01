-- Migration 029 : supprimer un bien n'efface plus son historique.
--   1. supprime_le : date de suppression d'un bien qui a déjà servi (candidature, location, document…). Il n'est plus
--      visible ni modifiable, mais ses paiements, baux, quittances et états des lieux restent consultables.
--      Un bien qui n'a jamais servi est toujours effacé pour de bon.
--   2. Un bien supprimé reste « suspendu » : aucun traitement ne peut le remettre en ligne.
--   3. Filet de sécurité : la base refuse d'effacer un bien tant que des réservations ou des réclamations y sont
--      rattachées (avant, elle les effaçait en cascade, avec les paiements).
--
-- Additive et rejouable. À appliquer AVANT de déployer le code qui l'utilise. Annulation en bas (commentée).

ALTER TABLE public.logements ADD COLUMN IF NOT EXISTS supprime_le TIMESTAMP;

ALTER TABLE public.logements DROP CONSTRAINT IF EXISTS logements_supprime_suspendu_check;
ALTER TABLE public.logements ADD CONSTRAINT logements_supprime_suspendu_check
  CHECK (supprime_le IS NULL OR statut::text = 'suspendu');

ALTER TABLE public.reservations DROP CONSTRAINT IF EXISTS reservations_logement_id_fkey;
ALTER TABLE public.reservations ADD CONSTRAINT reservations_logement_id_fkey
  FOREIGN KEY (logement_id) REFERENCES public.logements(id) ON DELETE NO ACTION;

ALTER TABLE public.reclamations DROP CONSTRAINT IF EXISTS reclamations_logement_id_fkey;
ALTER TABLE public.reclamations ADD CONSTRAINT reclamations_logement_id_fkey
  FOREIGN KEY (logement_id) REFERENCES public.logements(id) ON DELETE NO ACTION;

-- Annulation (un bien supprimé redeviendrait seulement « suspendu ») :
-- ALTER TABLE public.reservations DROP CONSTRAINT reservations_logement_id_fkey, ADD CONSTRAINT reservations_logement_id_fkey FOREIGN KEY (logement_id) REFERENCES public.logements(id) ON DELETE CASCADE;
-- ALTER TABLE public.reclamations DROP CONSTRAINT reclamations_logement_id_fkey, ADD CONSTRAINT reclamations_logement_id_fkey FOREIGN KEY (logement_id) REFERENCES public.logements(id) ON DELETE CASCADE;
-- ALTER TABLE public.logements DROP CONSTRAINT logements_supprime_suspendu_check, DROP COLUMN supprime_le;
