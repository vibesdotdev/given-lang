-- A table that is always empty, so that anything pointing into it cannot be kept.
CREATE TABLE given_never (id INTEGER PRIMARY KEY);

-- These sentences are applied by triggers, which need two settings that SQLite leaves off. Each change
-- first tries both out: counting to 3 only works with one, and tidying up after an owner with the other.
CREATE TABLE given_count (n INTEGER PRIMARY KEY);
CREATE TRIGGER given_counts AFTER INSERT ON given_count WHEN NEW.n < 3 BEGIN INSERT INTO given_count VALUES (NEW.n + 1); END;
CREATE TABLE given_owner (id INTEGER PRIMARY KEY);
CREATE TABLE given_owned (id INTEGER PRIMARY KEY REFERENCES given_owner (id) ON DELETE CASCADE);
CREATE TABLE given_ready (id INTEGER PRIMARY KEY);
CREATE TRIGGER given_ready_tries AFTER INSERT ON given_ready BEGIN
  INSERT INTO given_count VALUES (1);
  INSERT INTO given_owner VALUES (1);
  INSERT INTO given_owned VALUES (1);
  DELETE FROM given_owner;
  SELECT RAISE(ABORT, 'Run "PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;" first. This database applies its own rules, and they need both.')
    WHERE (SELECT count(*) FROM given_count) < 3 OR EXISTS (SELECT 1 FROM given_owned);
  DELETE FROM given_count;
  DELETE FROM given_ready;
END;
«if logic.reacts»

-- The change that is going on, if any. A row that is changed when there is none is a change of its own. What is in changes/ does several things as
-- one change, between a row put in here and that row taken out again. Don't do that with anything else: it is only for what a sentence says.
-- It points into the table that is always empty, so a transaction that leaves a change half done cannot be kept.
CREATE TABLE given_change (one INTEGER PRIMARY KEY CHECK (one = 1), never INTEGER DEFAULT 1 REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE given_touched (kind TEXT NOT NULL, id INTEGER NOT NULL, did TEXT NOT NULL, round INTEGER NOT NULL);
CREATE TABLE given_round (n INTEGER PRIMARY KEY);
«end»
«if logic.me»

-- Whoever is asking for a change, or NULL for nobody:
--   BEGIN; UPDATE given_me SET who = 4; ...the change...; UPDATE given_me SET who = NULL; COMMIT;
-- It points into the table that is always empty, so a transaction that leaves it set cannot be kept.
CREATE TABLE given_me (one INTEGER PRIMARY KEY CHECK (one = 1), who INTEGER, never INTEGER GENERATED ALWAYS AS (who) STORED REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
INSERT INTO given_me (one) VALUES (1);
CREATE TRIGGER given_me_ready BEFORE UPDATE ON given_me BEGIN INSERT INTO given_ready VALUES (1); END;
«end»
«if logic.signing»
«if logic.signing.only»

-- One in here while what happens was asked for by nobody: it follows from a change, or the clock does it. It points into the table that is always
-- empty, so a transaction that leaves one here cannot be kept.
CREATE TABLE given_follows (n INTEGER PRIMARY KEY, never INTEGER DEFAULT 1 REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
«end»
«end»
