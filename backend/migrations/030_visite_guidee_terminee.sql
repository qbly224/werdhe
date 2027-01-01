-- Migration 030 : « Ne plus afficher » pour la visite guidée du tableau de bord.
-- Le choix est enregistré sur le compte : il vaut sur tous les appareils (avant, seulement dans le navigateur utilisé).
-- La présentation de bienvenue garde sa colonne existante, onboarding_termine.
-- Additive et rejouable. À appliquer AVANT de déployer le code qui l'utilise.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS visite_terminee BOOLEAN NOT NULL DEFAULT FALSE;

-- Annulation : ALTER TABLE public.users DROP COLUMN IF EXISTS visite_terminee;
