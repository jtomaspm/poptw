CREATE TABLE IF NOT EXISTS worlds (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    market text NOT NULL,
    code text NOT NULL UNIQUE,
    number integer NOT NULL CHECK (number > 0)
);

CREATE TABLE IF NOT EXISTS players (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    world_id bigint NOT NULL REFERENCES worlds(id),
    game_id bigint,
    username text NOT NULL,
    username_key text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS players_game_id ON players(world_id, game_id) WHERE game_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS players_provisional ON players(world_id, username_key) WHERE game_id IS NULL;

CREATE TABLE IF NOT EXISTS clients (
    id uuid PRIMARY KEY,
    installation_id uuid NOT NULL,
    player_id bigint NOT NULL REFERENCES players(id),
    version text NOT NULL,
    paused boolean NOT NULL,
    last_seen timestamptz NOT NULL,
    last_error text,
    UNIQUE (installation_id, player_id)
);

CREATE TABLE IF NOT EXISTS commands (
    id uuid PRIMARY KEY,
    client_id uuid NOT NULL REFERENCES clients(id),
    kind text NOT NULL,
    status text NOT NULL CHECK (status IN ('Pending', 'Acknowledged', 'Completed', 'Failed', 'Expired')),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    acknowledged_at timestamptz,
    finished_at timestamptz,
    detail text
);
CREATE INDEX IF NOT EXISTS commands_delivery ON commands(client_id, status, created_at);
