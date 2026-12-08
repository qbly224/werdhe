-- Migration 023 : référentiel géographique de la Guinée (fichier de travail du 1er décembre 2026).
--
-- Source : referentiel_geographique_werdhe_guinee.xlsx (régions, préfectures, sous-préfectures INS,
-- communes de Conakry). Le fichier précise que c'est une BASE DE DÉMARRAGE, pas un référentiel
-- administratif certifié : les sous-préfectures INS précèdent la réforme du 20/08/2026 (rattachements à
-- revérifier) et les 11 nouvelles préfectures n'ont pas encore de sous-préfectures. Le champ « statut » de
-- chaque ligne garde cette réserve ; « actif » et « date_debut / date_fin » permettent de suivre les réformes.
--
-- Modèle (identifiants numériques stables, les noms ne sont jamais des clés) :
--   regions (zone spéciale pour Conakry) → prefectures → communes (communes de Conakry ou sous-préfectures)
--   → quartiers (suggestions, non exhaustives). Les logements gardent region_id / prefecture_id / commune_id.
--
-- Données existantes conservées :
--   * à Conakry, les 5 anciennes « préfectures » (Kaloum, Dixinn, Matam, Ratoma, Matoto) étaient en réalité des
--     communes, et les 26 anciennes « communes » des quartiers : elles deviennent des communes (sous la
--     préfecture Conakry) et des quartiers ; les logements concernés sont repointés ;
--   * les logements « Kolaboui » sans région sont rattachés à Boké (sous-préfecture Kolaboui de la préfecture de Boké).
--
-- Rejouable (IF NOT EXISTS / ON CONFLICT / NOT EXISTS). Script d'annulation en bas du fichier (commenté).

-- ─── 1. Colonnes et contraintes ────────────────────────────────────────────
ALTER TABLE regions
  ADD COLUMN IF NOT EXISTS type       VARCHAR(20) NOT NULL DEFAULT 'region',
  ADD COLUMN IF NOT EXISTS statut     TEXT,
  ADD COLUMN IF NOT EXISTS source     TEXT,
  ADD COLUMN IF NOT EXISTS alias      TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS actif      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS date_debut DATE,
  ADD COLUMN IF NOT EXISTS date_fin   DATE;

ALTER TABLE prefectures
  ADD COLUMN IF NOT EXISTS statut     TEXT,
  ADD COLUMN IF NOT EXISTS source     TEXT,
  ADD COLUMN IF NOT EXISTS alias      TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS actif      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS date_debut DATE,
  ADD COLUMN IF NOT EXISTS date_fin   DATE;

ALTER TABLE communes
  ADD COLUMN IF NOT EXISTS statut     TEXT,
  ADD COLUMN IF NOT EXISTS source     TEXT,
  ADD COLUMN IF NOT EXISTS alias      TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS actif      BOOLEAN NOT NULL DEFAULT TRUE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'regions_type_check') THEN
    ALTER TABLE regions ADD CONSTRAINT regions_type_check CHECK (type IN ('region', 'zone_speciale'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_prefectures_nom ON prefectures(nom);
CREATE UNIQUE INDEX IF NOT EXISTS uq_communes_prefecture_nom ON communes(prefecture_id, nom);

-- Suggestions de quartiers (non exhaustives : à valider commune par commune auprès du MATD / des collectivités)
CREATE TABLE IF NOT EXISTS quartiers (
  id          SERIAL PRIMARY KEY,
  commune_id  INTEGER NOT NULL REFERENCES communes(id) ON DELETE CASCADE,
  nom         VARCHAR(100) NOT NULL,
  statut      TEXT,
  actif       BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_quartiers_commune_nom UNIQUE (commune_id, nom)
);
ALTER TABLE quartiers ENABLE ROW LEVEL SECURITY;

-- ─── 2. Régions ────────────────────────────────────────────────────────────
UPDATE regions SET nom = 'Nzérékoré', alias = ARRAY['N''Zérékoré'] WHERE nom = 'N''Zérékoré';

INSERT INTO regions (nom, type, statut, source)
SELECT v.nom, v.type, v.statut, 'Référentiel Werdhè 2026-12-01'
FROM (VALUES
  ('Boké', 'region', 'Créée avant 2026'),
  ('Kindia', 'region', 'Créée avant 2026'),
  ('Mamou', 'region', 'Créée avant 2026'),
  ('Labé', 'region', 'Créée avant 2026'),
  ('Faranah', 'region', 'Créée avant 2026'),
  ('Kankan', 'region', 'Créée avant 2026'),
  ('Nzérékoré', 'region', 'Créée avant 2026'),
  ('Siguiri', 'region', 'Nouvelle région - décret du 20/08/2026'),
  ('Beyla', 'region', 'Nouvelle région - décret du 20/08/2026'),
  ('Conakry', 'zone_speciale', 'À traiter séparément des régions administratives')
) AS v(nom, type, statut)
ON CONFLICT (nom) DO UPDATE SET type = EXCLUDED.type, statut = EXCLUDED.statut, source = EXCLUDED.source;

UPDATE regions SET date_debut = DATE '2026-08-20' WHERE nom IN ('Siguiri', 'Beyla') AND date_debut IS NULL;

-- ─── 3. Préfectures ────────────────────────────────────────────────────────
UPDATE prefectures SET nom = 'Nzérékoré', alias = ARRAY['N''Zérékoré'] WHERE nom = 'N''Zérékoré';
UPDATE prefectures SET nom = 'Guéckédou', alias = ARRAY['Guékédou'] WHERE nom = 'Guékédou';

DROP TABLE IF EXISTS _pref_fichier;
CREATE TEMP TABLE _pref_fichier (region TEXT, nom TEXT, statut TEXT, source TEXT);
INSERT INTO _pref_fichier VALUES
  ('Boké', 'Boffa', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Boké', 'Boké', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Boké', 'Fria', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Boké', 'Gaoual', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Boké', 'Koundara', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Boké', 'Kamsar', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Kindia', 'Coyah', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kindia', 'Dubréka', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kindia', 'Forécariah', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kindia', 'Kindia', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kindia', 'Télimélé', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Mamou', 'Dalaba', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Mamou', 'Mamou', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Mamou', 'Pita', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Mamou', 'Timbo', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Labé', 'Koubia', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Labé', 'Labé', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Labé', 'Lélouma', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Labé', 'Mali', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Labé', 'Tougué', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Faranah', 'Dabola', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Faranah', 'Dinguiraye', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Faranah', 'Faranah', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Faranah', 'Kissidougou', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kankan', 'Kankan', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kankan', 'Kérouané', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kankan', 'Kouroussa', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kankan', 'Mandiana', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Kankan', 'Tokounou', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Kankan', 'Dialakoro', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Kankan', 'Sabadou-Baranama', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Nzérékoré', 'Guéckédou', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Nzérékoré', 'Lola', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Nzérékoré', 'Macenta', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Nzérékoré', 'Nzérékoré', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Nzérékoré', 'Yomou', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Siguiri', 'Siguiri', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Siguiri', 'Doko', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Siguiri', 'Siguirini', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Siguiri', 'Kintinian', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Beyla', 'Beyla', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026'),
  ('Beyla', 'Sinko', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Beyla', 'Kouankan', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Beyla', 'Karala', 'Nouvelle préfecture créée le 20/08/2026', 'Décret D/2026/0258/PRG/SGG'),
  ('Conakry', 'Conakry', 'Préfecture antérieure', 'Référentiel INS antérieur; rattachement à contrôler après réforme 2026');

-- Nouvelles préfectures
INSERT INTO prefectures (nom, region_id, statut, source, date_debut)
SELECT f.nom, r.id, f.statut, f.source,
       CASE WHEN f.statut LIKE 'Nouvelle préfecture%' THEN DATE '2026-08-20' END
FROM _pref_fichier f JOIN regions r ON r.nom = f.region
WHERE NOT EXISTS (SELECT 1 FROM prefectures p WHERE p.nom = f.nom);

-- Préfectures existantes : rattachement et statut selon le fichier (Siguiri et Beyla passent dans leur nouvelle région)
UPDATE prefectures p
SET region_id = r.id, statut = f.statut, source = f.source
FROM _pref_fichier f JOIN regions r ON r.nom = f.region
WHERE p.nom = f.nom;

-- ─── 4. Conakry : communes (ex-« préfectures »), quartiers (ex-« communes ») ─
DROP TABLE IF EXISTS _old_pref;
CREATE TEMP TABLE _old_pref AS
  SELECT p.id, p.nom FROM prefectures p JOIN regions r ON r.id = p.region_id
  WHERE r.nom = 'Conakry' AND p.nom IN ('Kaloum', 'Dixinn', 'Matam', 'Ratoma', 'Matoto');
DROP TABLE IF EXISTS _old_quartier;
CREATE TEMP TABLE _old_quartier AS
  SELECT c.id, c.nom, op.nom AS commune_nom
  FROM communes c JOIN _old_pref op ON op.id = c.prefecture_id;

INSERT INTO communes (nom, prefecture_id, type, statut, source)
SELECT v.nom, p.id, 'commune', 'Liste à confirmer avec l''acte MATD en vigueur', 'Référentiel Werdhè 2026-12-01'
FROM (VALUES
  ('Kaloum'),
  ('Dixinn'),
  ('Matam'),
  ('Ratoma'),
  ('Matoto'),
  ('Kassa'),
  ('Gbessia'),
  ('Tombolia'),
  ('Lambanyi'),
  ('Sonfonia'),
  ('Kagbélén'),
  ('Sanoyah'),
  ('Manéah')
) AS v(nom)
JOIN prefectures p ON p.nom = 'Conakry'
ON CONFLICT (prefecture_id, nom) DO NOTHING;

INSERT INTO quartiers (commune_id, nom, statut)
SELECT c.id, oq.nom, 'Issu de l''ancien référentiel Werdhè (à valider)'
FROM _old_quartier oq
JOIN prefectures p ON p.nom = 'Conakry'
JOIN communes c ON c.prefecture_id = p.id AND c.nom = oq.commune_nom
ON CONFLICT (commune_id, nom) DO NOTHING;

-- Logements : repointés vers la préfecture Conakry et la commune correspondante
UPDATE logements l
SET prefecture_id = pc.id,
    commune_id    = c.id
FROM _old_pref op, prefectures pc, communes c
WHERE l.prefecture_id = op.id
  AND pc.nom = 'Conakry'
  AND c.prefecture_id = pc.id AND c.nom = op.nom;

UPDATE logements l
SET prefecture_id = pc.id,
    commune_id    = c.id
FROM _old_quartier oq, prefectures pc, communes c
WHERE l.commune_id = oq.id
  AND pc.nom = 'Conakry'
  AND c.prefecture_id = pc.id AND c.nom = oq.commune_nom;

-- Garde-fou : plus aucune référence aux anciennes lignes avant suppression
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM logements l WHERE l.prefecture_id IN (SELECT id FROM _old_pref) OR l.commune_id IN (SELECT id FROM _old_quartier)) THEN
    RAISE EXCEPTION 'Des logements référencent encore les anciennes préfectures/communes de Conakry';
  END IF;
END $$;

DELETE FROM communes WHERE id IN (SELECT id FROM _old_quartier);
DELETE FROM prefectures WHERE id IN (SELECT id FROM _old_pref);

-- ─── 5. Sous-préfectures (INS) : stockées comme communes de type « sous_prefecture » ──
INSERT INTO communes (nom, prefecture_id, type, statut, source)
SELECT v.nom, p.id, 'sous_prefecture', v.statut, 'INS (liste consultée en 2026, antérieure à la réforme du 20/08/2026 : rattachement à revérifier)'
FROM (VALUES
  ('Boffa', 'Boffa-Centre', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Colia', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Doupro', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Koba-Tatema', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Lisso', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Mankountan', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Tamita', 'Référentiel INS consulté en 2026'),
  ('Boffa', 'Tougnifili', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Bintimodiya', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Boké-Centre', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Dabiss', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Kamsar', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Kanfarande', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Kolaboui', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Malapouyah', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Sangaredi', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Sansalé', 'Référentiel INS consulté en 2026'),
  ('Boké', 'Tanènè', 'Référentiel INS consulté en 2026'),
  ('Fria', 'Baguinet', 'Référentiel INS consulté en 2026'),
  ('Fria', 'Banguingny', 'Référentiel INS consulté en 2026'),
  ('Fria', 'Fria-Centre', 'Référentiel INS consulté en 2026'),
  ('Fria', 'Tormelin', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Foulamory', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Gaoual-Centre', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Kakony', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Koumbia', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Kounsitel', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Malanta', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Touba', 'Référentiel INS consulté en 2026'),
  ('Gaoual', 'Wendou M''bour', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Guingan', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Kamaby', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Koundara-Centre', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Sambailo', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Sareboido', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Termessè', 'Référentiel INS consulté en 2026'),
  ('Koundara', 'Youkounkoun', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Arfamoussaya', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Banko', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Bissikrima', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Dabola-Centre', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Dogomet', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Kankama', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Kindoye', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'Konindou', 'Référentiel INS consulté en 2026'),
  ('Dabola', 'N''Dema', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Banora', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Dialakoro', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Diatifere', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Dinguiraye-Centre', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Gagnakali', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Kalinko', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Lansanya', 'Référentiel INS consulté en 2026'),
  ('Dinguiraye', 'Selouma', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Ballaya', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Bambaya', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Bantoun', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Banian', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Beindou', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Dantiliy', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Faranah-Centre', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Gnaleah', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Heremakonon', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Kobikoro', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Maréla', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Passayah', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Sandeniah', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Songoyah', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Tindo', 'Référentiel INS consulté en 2026'),
  ('Faranah', 'Tiro', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Albadariah', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Banama', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Bardou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Beindou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Fermesadou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Firawa (Yomadou)', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Gbangbadou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Kissidougou-Centre', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Koundiatou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Manfran', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Sangardo', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Yende-Millimou', 'Référentiel INS consulté en 2026'),
  ('Kissidougou', 'Yombiro', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Balandougou', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Bate-nafadji', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Boula', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Gberedou-Baranama', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Kankan-Centre', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Karifamoriyah', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Koumban', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Mamouroudou', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Missamana', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Moribayah', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Sabadou-Baranama', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Tinti-Oulen', 'Référentiel INS consulté en 2026'),
  ('Kankan', 'Tokounou', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Banankoro', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Damaro', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Kérouané-Centre', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Komodou', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Kounsankoro', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Linko', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Sibiribaro', 'Référentiel INS consulté en 2026'),
  ('Kérouané', 'Soromaya', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Babila', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Balato', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Banfele', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Baro', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Cissela', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Douako', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Doura', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Kiniero', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Komola-Koura', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Koumana', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Kouroussa-Centre', 'Référentiel INS consulté en 2026'),
  ('Kouroussa', 'Sanguiana', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Balandougouba', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Dialakoro', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Faralako', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Kantoumanina', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Kinieran', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Kondianakoro', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Koundian', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Mandiana-Centre', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Morodou', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Niantania', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Saladou', 'Référentiel INS consulté en 2026'),
  ('Mandiana', 'Sansando', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Bankon', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Doko', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Franwalia', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Kiniebakoura', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Kintinian', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Malea', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Naboun', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Niagassola', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Niandankoro', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Norassoba', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Nounkounkan', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Siguiri-Centre', 'Référentiel INS consulté en 2026'),
  ('Siguiri', 'Siguirini', 'Référentiel INS consulté en 2026'),
  ('Coyah', 'Coyah-Centre', 'Référentiel INS consulté en 2026'),
  ('Coyah', 'Kouriya', 'Référentiel INS consulté en 2026'),
  ('Coyah', 'Manéah', 'Référentiel INS consulté en 2026'),
  ('Coyah', 'Wonkifong', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Badi', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Dubréka-Centre', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Falessadé', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Khorira', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Ouassou', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Tanènè', 'Référentiel INS consulté en 2026'),
  ('Dubréka', 'Tondon', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Alassoya', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Benty', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Farmoriah', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Forécariah-Centre', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Kaback', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Kakossa', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Kallia', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Maferenya', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Moussaya', 'Référentiel INS consulté en 2026'),
  ('Forécariah', 'Sikhourou', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Bangouyah', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Damankanyah', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Friguiagbé', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Kindia-Centre', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Kolenté', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Linsan', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Madina Oula', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Mambiya', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Molota', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Samaya', 'Référentiel INS consulté en 2026'),
  ('Kindia', 'Souguéta', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Bourouwal', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Daramagnaky', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Gougoudjé', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Koba', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Kollet', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Konsotamy', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Missira', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Santou', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Sarekaly', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Sinta', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Sogolon', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Tarihoyé', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Télimélé-Centre', 'Référentiel INS consulté en 2026'),
  ('Télimélé', 'Thionthian', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Fafaya', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Gadha Woundou', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Koubia-Centre', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Matakaou', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Missira', 'Référentiel INS consulté en 2026'),
  ('Koubia', 'Pilimini', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Dalein', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Daralabé', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Diari', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Dionfo', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Garambé', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Hafia', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Kaalan', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Kouramangui', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Labé-Centre', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Noussy', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Popodara', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Sannoun', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Tarambaly', 'Référentiel INS consulté en 2026'),
  ('Labé', 'Tountouroun', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Balaya', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Djountou', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Hérico', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Korbè', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Lafou', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Lélouma-Centre', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Linsansaran', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Manda', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Parawol', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Sagalé', 'Référentiel INS consulté en 2026'),
  ('Lélouma', 'Tyanguel-Bori', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Balaki', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Donghol Sigon', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Dougountouny', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Fougou', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Gayah', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Hidayatou', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Lebekere', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Madina Wora', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Mali-Centre', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Salambande', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Teliré', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Touba', 'Référentiel INS consulté en 2026'),
  ('Mali', 'Yembereng', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Fatako', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Fello Koundoua', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Kansangui', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Kolangui', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Kollet', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Konah', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Kouratongo', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Koyin', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Tangaly', 'Référentiel INS consulté en 2026'),
  ('Tougué', 'Tougué-Centre', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Bodié', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Dalaba-Centre', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Ditinn', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Kaalan', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Kankalabé', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Kébali', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Koba', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Mafara', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Mitty', 'Référentiel INS consulté en 2026'),
  ('Dalaba', 'Mombeyah', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Bouliwel', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Dounet', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Gongorèt', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Kégnéko', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Konkouré', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Mamou-Centre', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Nyagara', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Ouré-Kaba', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Porédaka', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Saramoussaya', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Soyah', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Téguéréya', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Timbo', 'Référentiel INS consulté en 2026'),
  ('Mamou', 'Tolo', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Bantignel', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Bourouwal Tappé', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Dongol Touma', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Gongorè', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Ley-Miro', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Maci', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Ninguelandé', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Pita-Centre', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Sangaréah', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Sintaly', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Timbi-Madina', 'Référentiel INS consulté en 2026'),
  ('Pita', 'Timbi-Touny', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Beyla-Centre', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Boola', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Diarraguerela', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Diassadou', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Fouala', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Gbackédou', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Gbéssoba', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Karala', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Koumandou', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Mousadou', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Nionsomoridou', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Samana', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Sinko', 'Référentiel INS consulté en 2026'),
  ('Beyla', 'Sokourala', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Bolodou', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Fangamadou', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Guéckédou-Centre', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Guéndembou', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Kassadou', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Koundou', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Nongoa', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Ouendé Kénéma', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Tékoulo', 'Référentiel INS consulté en 2026'),
  ('Guéckédou', 'Terméssadou Djibo', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Bossou', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Foumbadou', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Gama Berema', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Guéassou', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Kokota', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Laine', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Lola-Centre', 'Référentiel INS consulté en 2026'),
  ('Lola', 'N''Zoo', 'Référentiel INS consulté en 2026'),
  ('Lola', 'Tounkarata', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Balizia', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Binikala', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Bofossou', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Daro', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Fassankoni', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Kouankan', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Koyama', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Macenta-Centre', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'N''Zébéla', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Orémaï', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Panziazou', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Semgbédou', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Sérédou', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Vasérédou', 'Référentiel INS consulté en 2026'),
  ('Macenta', 'Watanka', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Bounouma', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Gouécké', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Kobéla', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Koropara', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Koulé', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Nzérékoré-Centre', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Palé', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Samoé', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Soulouma', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Womey', 'Référentiel INS consulté en 2026'),
  ('Nzérékoré', 'Yalenzou', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Banié', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Bheta', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Bignamou', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Bowé', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Diécké', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Péla', 'Référentiel INS consulté en 2026'),
  ('Yomou', 'Yomou-Centre', 'Référentiel INS consulté en 2026'),
  ('Conakry', 'Dixinn', 'Référentiel INS antérieur'),
  ('Conakry', 'Kaloum', 'Référentiel INS antérieur'),
  ('Conakry', 'Matam', 'Référentiel INS antérieur'),
  ('Conakry', 'Matoto', 'Référentiel INS antérieur'),
  ('Conakry', 'Ratoma', 'Référentiel INS antérieur'),
  ('Conakry', 'Kassa', 'Référentiel INS antérieur')
) AS v(prefecture, nom, statut)
JOIN prefectures p ON p.nom = v.prefecture
ON CONFLICT (prefecture_id, nom) DO NOTHING;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'communes_type_check') THEN
    ALTER TABLE communes ADD CONSTRAINT communes_type_check CHECK (type IN ('commune', 'sous_prefecture'));
  END IF;
END $$;

-- ─── 6. Logements « Kolaboui » sans région : rattachés à Boké ──────────────
UPDATE logements l
SET region_id = p.region_id, prefecture_id = p.id, commune_id = c.id
FROM prefectures p JOIN communes c ON c.prefecture_id = p.id
WHERE lower(trim(l.ville)) = 'kolaboui'
  AND l.region_id IS NULL AND l.prefecture_id IS NULL AND l.commune_id IS NULL
  AND p.nom = 'Boké' AND c.nom = 'Kolaboui';

DROP TABLE IF EXISTS _pref_fichier;
DROP TABLE IF EXISTS _old_pref;
DROP TABLE IF EXISTS _old_quartier;

-- ─── Annulation (à n'utiliser qu'en dernier recours : les logements rattachés perdraient leur lien) ──
-- DROP TABLE IF EXISTS quartiers;
-- (les anciennes lignes de Conakry ne sont pas reconstituées automatiquement)
