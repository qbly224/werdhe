-- Migration 026 : paiement de plusieurs mois en avance et signalement de paiement en espèces par mois.
--   * nb_mois : jusqu'à 12 mois payables d'avance en une fois (la contrainte limitait à 3) ;
--   * operateur : 'especes' est accepté, pour que le locataire signale un paiement en espèces pour un mois
--     donné (même circuit que les déclarations mobiles : le propriétaire confirme, une quittance par mois).
--
-- N'élargit que deux contraintes CHECK existantes ; aucune ligne n'est modifiée. Rejouable.
-- Annulation en bas du fichier (commentée ; à n'exécuter qu'après avoir vérifié qu'aucune ligne ne dépasse 3 mois
-- ni n'utilise 'especes').

ALTER TABLE paiements DROP CONSTRAINT IF EXISTS paiements_operateur_check;
ALTER TABLE paiements ADD CONSTRAINT paiements_operateur_check
  CHECK (operateur IS NULL OR operateur IN ('orange_money', 'mtn_momo', 'especes'));

ALTER TABLE paiements DROP CONSTRAINT IF EXISTS paiements_nb_mois_check;
ALTER TABLE paiements ADD CONSTRAINT paiements_nb_mois_check
  CHECK (nb_mois IS NULL OR nb_mois BETWEEN 1 AND 12);

-- ─── Annulation ─────────────────────────────────────────────────────────
-- ALTER TABLE paiements DROP CONSTRAINT IF EXISTS paiements_operateur_check;
-- ALTER TABLE paiements ADD CONSTRAINT paiements_operateur_check CHECK (operateur IS NULL OR operateur IN ('orange_money', 'mtn_momo'));
-- ALTER TABLE paiements DROP CONSTRAINT IF EXISTS paiements_nb_mois_check;
-- ALTER TABLE paiements ADD CONSTRAINT paiements_nb_mois_check CHECK (nb_mois IS NULL OR nb_mois BETWEEN 1 AND 3);
