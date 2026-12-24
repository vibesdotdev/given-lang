CREATE TRIGGER "given_one_«show list as table»_«lower on»" BEFORE «on» ON «show list as set» BEGIN
  SELECT RAISE(ABORT, 'There is always exactly one «t name».');
END;
