«know it ""»«know self ""»
-- Whatever breaks this is listed here, pointing into a table that is always empty. So a change can pass
-- through a broken state, but cannot be kept while it is in one.
CREATE TABLE "given_«snake r.name»" (id INTEGER PRIMARY KEY, why TEXT NOT NULL DEFAULT '«t r.told»', never INTEGER DEFAULT 1 REFERENCES given_never (id) DEFERRABLE INITIALLY DEFERRED);
INSERT INTO "given_«snake r.name»" (id, never) SELECT id, NULL FROM («show this as offenders»);
