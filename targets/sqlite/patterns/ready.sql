CREATE TRIGGER "given_ready_«show list as table»_«lower on»" BEFORE «on» ON «show list as set» BEGIN
  INSERT INTO given_ready VALUES (1);
END;
