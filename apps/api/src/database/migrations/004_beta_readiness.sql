-- Migration 004 — Préparation de la bêta : blocage, signalement, mesure d'usage.
-- Uniquement des ajouts : l'ancienne version de l'API continue de fonctionner.

-- Blocages. Vérifiés dans les deux sens : aucun des deux ne voit l'autre.
CREATE TABLE blocks (
  blocker_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX idx_blocks_blocked ON blocks(blocked_id);

-- Signalements. SET NULL et non CASCADE : supprimer son compte ne doit pas
-- effacer la trace d'un signalement.
CREATE TABLE reports (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reporter_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  reported_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  reason       VARCHAR(30) NOT NULL,
  details      TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  handled_at   TIMESTAMPTZ
);
CREATE INDEX idx_reports_open ON reports(created_at) WHERE handled_at IS NULL;

-- Mesure d'usage : une ligne par personne et par jour d'utilisation (retours
-- à J+7). Rien d'autre : ni page vue, ni IP, ni appareil.
CREATE TABLE user_activity (
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date     DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (user_id, date)
);

-- Compteur anonyme : les comptes supprimés disparaissent des autres
-- statistiques, on garde au moins leur nombre.
CREATE TABLE account_deletions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  deleted_on  DATE NOT NULL DEFAULT CURRENT_DATE
);
