-- =====================================================================
-- CodeTrail database schema (PostgreSQL 14+)
-- Run with:  psql "$DATABASE_URL" -f server/db/schema.sql
-- Safe to re-run: every object uses IF NOT EXISTS.
-- =====================================================================

-- ---------- 1. users ------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username       VARCHAR(30)  NOT NULL,
  email          VARCHAR(255) NOT NULL,          -- private: never returned by public APIs
  password_hash  TEXT         NOT NULL,          -- bcrypt hash: never returned by any API
  role           VARCHAR(10)  NOT NULL DEFAULT 'user'
                 CHECK (role IN ('user', 'admin')),
  bio            VARCHAR(280) NOT NULL DEFAULT '',
  avatar_key     VARCHAR(20)  NOT NULL DEFAULT 'avatar-1',   -- preset avatar, no file uploads
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Case-insensitive uniqueness ("Ravi" and "ravi" are the same user)
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uq ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq    ON users (lower(email));

-- ---------- 2. platforms -------------------------------------------
CREATE TABLE IF NOT EXISTS platforms (
  id        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      VARCHAR(50) NOT NULL UNIQUE,         -- LeetCode, GeeksforGeeks, ...
  base_url  VARCHAR(200)
);

-- ---------- 3. topics ----------------------------------------------
CREATE TABLE IF NOT EXISTS topics (
  id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR(60) NOT NULL UNIQUE,             -- Arrays, Graphs, Dynamic Programming, ...
  slug  VARCHAR(60) NOT NULL UNIQUE
);

-- ---------- 4. problems --------------------------------------------
CREATE TABLE IF NOT EXISTS problems (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title        VARCHAR(200) NOT NULL,
  url          VARCHAR(500) NOT NULL UNIQUE,
  platform_id  INTEGER      NOT NULL REFERENCES platforms(id) ON DELETE RESTRICT,
  difficulty   VARCHAR(6)   NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  summary      VARCHAR(500) NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS problems_difficulty_idx ON problems (difficulty);
CREATE INDEX IF NOT EXISTS problems_platform_idx   ON problems (platform_id);

-- ---------- 5. problem_topics (many-to-many) ------------------------
CREATE TABLE IF NOT EXISTS problem_topics (
  problem_id  INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  topic_id    INTEGER NOT NULL REFERENCES topics(id)   ON DELETE CASCADE,
  PRIMARY KEY (problem_id, topic_id)
);
CREATE INDEX IF NOT EXISTS problem_topics_topic_idx ON problem_topics (topic_id);

-- ---------- 6. user_problem_progress --------------------------------
-- ONE row per (user, problem). This is what makes "unique solved count" safe:
-- marking a problem solved twice updates the same row instead of adding a new one.
CREATE TABLE IF NOT EXISTS user_problem_progress (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           INTEGER     NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  problem_id        INTEGER     NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  status            VARCHAR(10) NOT NULL CHECK (status IN ('solved', 'attempted', 'revisit')),
  language          VARCHAR(30) NOT NULL DEFAULT '',
  approach          TEXT        NOT NULL DEFAULT '',
  notes             TEXT        NOT NULL DEFAULT '',
  time_complexity   VARCHAR(40) NOT NULL DEFAULT '',
  space_complexity  VARCHAR(40) NOT NULL DEFAULT '',
  solved_date       DATE,                         -- editable, display only
  first_solved_at   TIMESTAMPTZ,                  -- set ONCE by the server, never edited: used for XP, streaks, leaderboards
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT one_record_per_user_problem UNIQUE (user_id, problem_id),
  -- The database itself refuses a "solved" row that has no credit timestamp.
  CONSTRAINT solved_has_credit_time CHECK (status <> 'solved' OR first_solved_at IS NOT NULL),
  CONSTRAINT notes_not_huge CHECK (length(notes) <= 5000 AND length(approach) <= 5000)
);
CREATE INDEX IF NOT EXISTS progress_user_status_idx ON user_problem_progress (user_id, status);
CREATE INDEX IF NOT EXISTS progress_problem_idx     ON user_problem_progress (problem_id);
-- Leaderboard queries filter on solved rows by time window
CREATE INDEX IF NOT EXISTS progress_solved_time_idx
  ON user_problem_progress (first_solved_at) WHERE status = 'solved';

-- ---------- 7. techniques -------------------------------------------
CREATE TABLE IF NOT EXISTS techniques (
  id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR(60) NOT NULL UNIQUE              -- Two Pointers, Sliding Window, Memoization, ...
);

-- ---------- 8. progress_techniques (many-to-many) -------------------
CREATE TABLE IF NOT EXISTS progress_techniques (
  progress_id   INTEGER NOT NULL REFERENCES user_problem_progress(id) ON DELETE CASCADE,
  technique_id  INTEGER NOT NULL REFERENCES techniques(id)            ON DELETE CASCADE,
  PRIMARY KEY (progress_id, technique_id)
);

-- ---------- 9. achievements -----------------------------------------
CREATE TABLE IF NOT EXISTS achievements (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code         VARCHAR(40)  NOT NULL UNIQUE,
  name         VARCHAR(60)  NOT NULL,
  description  VARCHAR(200) NOT NULL,
  threshold    INTEGER      NOT NULL UNIQUE CHECK (threshold > 0)   -- unique problems solved needed
);

-- ---------- 10. user_achievements -----------------------------------
CREATE TABLE IF NOT EXISTS user_achievements (
  user_id         INTEGER     NOT NULL REFERENCES users(id)        ON DELETE CASCADE,
  achievement_id  INTEGER     NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  earned_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)          -- an achievement can only be earned once
);

-- ---------- 11. user_daily_activity ---------------------------------
-- One row per user per calendar day (IST, Asia/Kolkata) on which
-- at least one NEW problem was solved. Streaks and the heatmap read from here.
CREATE TABLE IF NOT EXISTS user_daily_activity (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_date  DATE    NOT NULL,
  solved_count   INTEGER NOT NULL DEFAULT 1 CHECK (solved_count > 0),
  PRIMARY KEY (user_id, activity_date)
);

-- ---------- 12. user_settings ---------------------------------------
CREATE TABLE IF NOT EXISTS user_settings (
  user_id                 INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  is_profile_public       BOOLEAN NOT NULL DEFAULT false,
  leetcode_url            VARCHAR(200),
  show_leetcode_publicly  BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT leetcode_url_is_https CHECK (leetcode_url IS NULL OR leetcode_url ~ '^https://')
);

-- ---------- Extra: login session storage ----------------------------
-- Used by connect-pg-simple so sessions survive server restarts
-- (the default in-memory store loses everyone's login on every deploy).
CREATE TABLE IF NOT EXISTS user_sessions (
  sid     VARCHAR      NOT NULL PRIMARY KEY,
  sess    JSON         NOT NULL,
  expire  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX IF NOT EXISTS user_sessions_expire_idx ON user_sessions (expire);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
 user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS roadmap_members (
 problem_id integer PRIMARY KEY REFERENCES problems(id) ON DELETE CASCADE,
 category text NOT NULL, position integer NOT NULL UNIQUE
);
