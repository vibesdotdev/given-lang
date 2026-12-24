«know it ""»
-- Whatever breaks this is listed here. A change can pass through a broken state, but is refused if it ends in one that is new.
CREATE TABLE "given_«snake r.name»" (id INTEGER PRIMARY KEY, new BOOLEAN NOT NULL DEFAULT 1);
INSERT INTO "given_«snake r.name»" (id, new) SELECT id, 0 FROM («show this as offenders»);
