-- Anything put in here is added to «show list as table» with an id of its own.
CREATE VIEW "given_add_«show list as table»" AS SELECT * FROM «show list as set»;
CREATE TRIGGER "given_adds_«show list as table»" INSTEAD OF INSERT ON "given_add_«show list as table»" BEGIN
  INSERT INTO «show list as set» ("id"«each x in blank», "«q x.name»"«end») VALUES ((SELECT id FROM "given_next_«show list as table»")«each x in blank», coalesce(NEW."«q x.name»", «show x.value as expr»)«end»);
END;
