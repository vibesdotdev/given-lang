CREATE TRIGGER "given_door_«show list as table»_«lower on»" BEFORE «on» ON «show list as set»
WHEN NOT EXISTS (SELECT 1 FROM given_follows) AND NOT EXISTS (SELECT 1 FROM «show logic.signing.set as set» WHERE id = «show who»)«if on is "INSERT"»«if name is logic.signing.set.thing» AND NOT (NOT EXISTS (SELECT 1 FROM «show logic.signing.set as set»)«each x in logic.signing.first» AND NEW."«q x.name»" = «show x.value as expr»«end»)«end»«end» BEGIN
  SELECT RAISE(ABORT, '«t logic.signing.only.tells»');
END;
