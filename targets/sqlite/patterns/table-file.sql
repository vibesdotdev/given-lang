CREATE TABLE «show list as set» (
  id INTEGER PRIMARY KEY AUTOINCREMENT«each f in fields»,
  «show f as column»«end»
);
CREATE TRIGGER "given_id_«show list as table»" BEFORE UPDATE OF id ON «show list as set» WHEN NEW.id IS NOT OLD.id BEGIN
  SELECT RAISE(ABORT, 'An id never changes.');
END;
-- The id the next one gets. Ids are never used twice.
CREATE VIEW "given_next_«show list as table»" AS SELECT max(coalesce((SELECT max(id) FROM «show list as set»), 0), coalesce((SELECT seq FROM sqlite_sequence WHERE name = '«show list as table»'), 0)) + 1 AS id;
«if single»
INSERT INTO «show list as set» ("id"«each x in start», "«q x.name»"«end») VALUES (1«each x in start», «show x.value as expr»«end»);
«end»
