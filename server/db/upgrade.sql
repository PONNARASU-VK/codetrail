CREATE TABLE IF NOT EXISTS password_reset_tokens (
 user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS roadmap_members (
 problem_id integer PRIMARY KEY REFERENCES problems(id) ON DELETE CASCADE,
 category text NOT NULL, position integer NOT NULL UNIQUE
);
