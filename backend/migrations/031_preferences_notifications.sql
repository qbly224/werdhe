-- Migration 031 : préférences de notification enregistrées sur le compte.
-- Objet JSON : une clé absente vaut « activé ». Clés : voir backend/src/services/preferencesNotif.js
-- Additive et rejouable. À appliquer AVANT de déployer le code qui l'utilise.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS preferences_notifications JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Annulation : ALTER TABLE public.users DROP COLUMN IF EXISTS preferences_notifications;
