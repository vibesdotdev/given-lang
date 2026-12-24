-- Everything at once: sqlite3 app.db < schema.sql

BEGIN;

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

CREATE TABLE "users" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL DEFAULT ''
);
CREATE TRIGGER "given_id_users" BEFORE UPDATE OF id ON "users" WHEN NEW.id IS NOT OLD.id BEGIN
  SELECT RAISE(ABORT, 'An id never changes.');
END;
-- The id the next one gets. Ids are never used twice.
CREATE VIEW "given_next_users" AS SELECT max(coalesce((SELECT max(id) FROM "users"), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = 'users'), 0)) + 1 AS id;

CREATE TABLE "rooms" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  "user" INTEGER NOT NULL DEFAULT 0 REFERENCES "users" (id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TRIGGER "given_id_rooms" BEFORE UPDATE OF id ON "rooms" WHEN NEW.id IS NOT OLD.id BEGIN
  SELECT RAISE(ABORT, 'An id never changes.');
END;
-- The id the next one gets. Ids are never used twice.
CREATE VIEW "given_next_rooms" AS SELECT max(coalesce((SELECT max(id) FROM "rooms"), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = 'rooms'), 0)) + 1 AS id;

CREATE TABLE "marks" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL DEFAULT ''
);
CREATE TRIGGER "given_id_marks" BEFORE UPDATE OF id ON "marks" WHEN NEW.id IS NOT OLD.id BEGIN
  SELECT RAISE(ABORT, 'An id never changes.');
END;
-- The id the next one gets. Ids are never used twice.
CREATE VIEW "given_next_marks" AS SELECT max(coalesce((SELECT max(id) FROM "marks"), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = 'marks'), 0)) + 1 AS id;

CREATE TRIGGER "given_ready_users_insert" BEFORE INSERT ON "users" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_users_update" BEFORE UPDATE ON "users" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_users_delete" BEFORE DELETE ON "users" BEGIN
  INSERT INTO given_ready VALUES (1);
END;

CREATE TRIGGER "given_ready_rooms_insert" BEFORE INSERT ON "rooms" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_rooms_update" BEFORE UPDATE ON "rooms" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_rooms_delete" BEFORE DELETE ON "rooms" BEGIN
  INSERT INTO given_ready VALUES (1);
END;

CREATE TRIGGER "given_ready_marks_insert" BEFORE INSERT ON "marks" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_marks_update" BEFORE UPDATE ON "marks" BEGIN
  INSERT INTO given_ready VALUES (1);
END;
CREATE TRIGGER "given_ready_marks_delete" BEFORE DELETE ON "marks" BEGIN
  INSERT INTO given_ready VALUES (1);
END;

-- Only add a mark when the number of rooms is at least 2 and the number of users equals 0.
CREATE TRIGGER "given_s006" BEFORE INSERT ON "marks"
WHEN NOT ((SELECT count(*) FROM "rooms" AS given_a) >= 2 AND (SELECT count(*) FROM "users" AS given_a) = 0) BEGIN
  SELECT RAISE(ABORT, 'A mark can only be added when there are at least 2 rooms and there is no user.');
END;

-- Only remove a room when the number of users equals 0.
CREATE TRIGGER "given_s008" BEFORE DELETE ON "rooms"
WHEN NOT ((SELECT count(*) FROM "users" AS given_a) = 0) BEGIN
  SELECT RAISE(ABORT, 'A room can only be removed when there is no user.');
END;

-- A room's user is settled when it is made.
CREATE TRIGGER "given_s002" BEFORE UPDATE ON "rooms"
WHEN (OLD."user" IS NOT NEW."user") AND NOT (0) BEGIN
  SELECT RAISE(ABORT, 'A room''s user is settled when it is made.');
END;

-- Refuse anything that leaves more than 1 user.
-- Whatever breaks this is listed here, pointing into a table that is always empty. So a change can pass
-- through a broken state, but cannot be kept while it is in one.
CREATE TABLE "given_s007" (id INTEGER PRIMARY KEY, why TEXT NOT NULL DEFAULT 'There can''t be more than 1 user.', never INTEGER DEFAULT 1 REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
INSERT INTO "given_s007" (id, never) SELECT id, NULL FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1);

-- Whenever a user is removed from users, remove rooms with user equals that user.
CREATE TABLE "given_s004" (id INTEGER PRIMARY KEY, "name");
INSERT INTO "given_s004" SELECT "id", "name" FROM (SELECT * FROM "users");
-- Whoever has been removed, until it is acted on. Taking them off this list is what does it.
CREATE TABLE "given_s004_due" (turn INTEGER PRIMARY KEY, id INTEGER, "name");
CREATE TRIGGER "given_s004_notes" AFTER DELETE ON "given_s004" BEGIN
  INSERT INTO "given_s004_due" ("id", "name") VALUES (OLD."id", OLD."name");
END;
CREATE TRIGGER "given_s004_happens" AFTER DELETE ON "given_s004_due" BEGIN
  DELETE FROM "rooms" WHERE "user" = OLD."id";
END;

-- Whenever a room is removed from rooms if the number of rooms is at least 2, add a mark.
CREATE TABLE "given_s005" (id INTEGER PRIMARY KEY, "user");
INSERT INTO "given_s005" SELECT "id", "user" FROM (SELECT * FROM "rooms");
-- Whoever has been removed, until it is acted on. Taking them off this list is what does it.
CREATE TABLE "given_s005_due" (turn INTEGER PRIMARY KEY, id INTEGER, "user");
CREATE TRIGGER "given_s005_notes" AFTER DELETE ON "given_s005" BEGIN
  INSERT INTO "given_s005_due" ("id", "user") VALUES (OLD."id", OLD."user");
END;
CREATE TRIGGER "given_s005_happens" AFTER DELETE ON "given_s005_due" WHEN (SELECT count(*) FROM "rooms" AS given_a) >= 2 BEGIN
  INSERT INTO "marks" ("id") VALUES ((SELECT id FROM "given_next_marks"));
END;

-- After any change to users: see who that adds to or takes from anything a sentence is about, then act on it.
CREATE TRIGGER "given_after_users_insert" AFTER INSERT ON "users" BEGIN
  DELETE FROM "given_s007" WHERE id NOT IN (SELECT id FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1));
  INSERT INTO "given_s007" ("id") SELECT "id" FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1) WHERE id NOT IN (SELECT id FROM "given_s007");
  DELETE FROM "given_s004" WHERE id = NEW.id AND id NOT IN (SELECT id FROM (SELECT * FROM "users"));
  INSERT INTO "given_s004" ("id", "name") SELECT "id", "name" FROM (SELECT * FROM "users") WHERE id = NEW.id AND id NOT IN (SELECT id FROM "given_s004");
  UPDATE "given_s004" SET "name" = x."name" FROM (SELECT * FROM "users") AS x WHERE "given_s004".id = NEW.id AND x.id = "given_s004".id;
  DELETE FROM "given_s004_due";
END;
CREATE TRIGGER "given_after_users_update" AFTER UPDATE ON "users" BEGIN
  DELETE FROM "given_s007" WHERE id NOT IN (SELECT id FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1));
  INSERT INTO "given_s007" ("id") SELECT "id" FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1) WHERE id NOT IN (SELECT id FROM "given_s007");
  DELETE FROM "given_s004" WHERE id = NEW.id AND id NOT IN (SELECT id FROM (SELECT * FROM "users"));
  INSERT INTO "given_s004" ("id", "name") SELECT "id", "name" FROM (SELECT * FROM "users") WHERE id = NEW.id AND id NOT IN (SELECT id FROM "given_s004");
  UPDATE "given_s004" SET "name" = x."name" FROM (SELECT * FROM "users") AS x WHERE "given_s004".id = NEW.id AND x.id = "given_s004".id;
  DELETE FROM "given_s004_due";
END;
CREATE TRIGGER "given_after_users_delete" AFTER DELETE ON "users" BEGIN
  DELETE FROM "given_s007" WHERE id NOT IN (SELECT id FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1));
  INSERT INTO "given_s007" ("id") SELECT "id" FROM (SELECT id FROM (SELECT * FROM "users") WHERE (SELECT count(*) FROM (SELECT * FROM "users")) > 1) WHERE id NOT IN (SELECT id FROM "given_s007");
  DELETE FROM "given_s004" WHERE id = OLD.id AND id NOT IN (SELECT id FROM (SELECT * FROM "users"));
  INSERT INTO "given_s004" ("id", "name") SELECT "id", "name" FROM (SELECT * FROM "users") WHERE id = OLD.id AND id NOT IN (SELECT id FROM "given_s004");
  UPDATE "given_s004" SET "name" = x."name" FROM (SELECT * FROM "users") AS x WHERE "given_s004".id = OLD.id AND x.id = "given_s004".id;
  DELETE FROM "given_s004_due";
END;

-- After any change to rooms: see who that adds to or takes from anything a sentence is about, then act on it.
CREATE TRIGGER "given_after_rooms_insert" AFTER INSERT ON "rooms" BEGIN
  DELETE FROM "given_s005" WHERE id = NEW.id AND id NOT IN (SELECT id FROM (SELECT * FROM "rooms"));
  INSERT INTO "given_s005" ("id", "user") SELECT "id", "user" FROM (SELECT * FROM "rooms") WHERE id = NEW.id AND id NOT IN (SELECT id FROM "given_s005");
  UPDATE "given_s005" SET "user" = x."user" FROM (SELECT * FROM "rooms") AS x WHERE "given_s005".id = NEW.id AND x.id = "given_s005".id;
  DELETE FROM "given_s005_due";
END;
CREATE TRIGGER "given_after_rooms_update" AFTER UPDATE ON "rooms" BEGIN
  DELETE FROM "given_s005" WHERE id = NEW.id AND id NOT IN (SELECT id FROM (SELECT * FROM "rooms"));
  INSERT INTO "given_s005" ("id", "user") SELECT "id", "user" FROM (SELECT * FROM "rooms") WHERE id = NEW.id AND id NOT IN (SELECT id FROM "given_s005");
  UPDATE "given_s005" SET "user" = x."user" FROM (SELECT * FROM "rooms") AS x WHERE "given_s005".id = NEW.id AND x.id = "given_s005".id;
  DELETE FROM "given_s005_due";
END;
CREATE TRIGGER "given_after_rooms_delete" AFTER DELETE ON "rooms" BEGIN
  DELETE FROM "given_s005" WHERE id = OLD.id AND id NOT IN (SELECT id FROM (SELECT * FROM "rooms"));
  INSERT INTO "given_s005" ("id", "user") SELECT "id", "user" FROM (SELECT * FROM "rooms") WHERE id = OLD.id AND id NOT IN (SELECT id FROM "given_s005");
  UPDATE "given_s005" SET "user" = x."user" FROM (SELECT * FROM "rooms") AS x WHERE "given_s005".id = OLD.id AND x.id = "given_s005".id;
  DELETE FROM "given_s005_due";
END;

-- After a change is refused as it is being kept, which SQLite only calls a FOREIGN KEY that failed: what to tell whoever asked, and the number
-- of the sentence that said no. Look before ROLLBACK.
CREATE VIEW given_refused AS SELECT why, '7' AS statement FROM "given_s007" WHERE never IS NOT NULL
  UNION SELECT 'There can''t be a room without its user.' AS why, '2' AS statement WHERE EXISTS (SELECT 1 FROM "rooms" AS x WHERE NOT EXISTS (SELECT 1 FROM "users" AS y WHERE y.id = x."user"));
-- Which sentence says what, for the ones that say it right away.
CREATE VIEW given_tells (statement, why) AS VALUES ('6', 'A mark can only be added when there are at least 2 rooms and there is no user.'),
  ('8', 'A room can only be removed when there is no user.'),
  ('2', 'A room''s user is settled when it is made.'),
  ('7', 'There can''t be more than 1 user.'),
  ('2', 'There can''t be a room without its user.');

COMMIT;
