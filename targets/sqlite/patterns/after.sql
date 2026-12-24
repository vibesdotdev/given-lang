CREATE TRIGGER "given_notes_«show list as table»_«lower on»" AFTER «on» ON «show list as set» WHEN EXISTS (SELECT 1 FROM given_change) BEGIN
  INSERT INTO given_touched VALUES ('«show list as table»', «row».id, '«on»', (SELECT count(*) FROM given_round));
END;
CREATE TRIGGER "given_after_«show list as table»_«lower on»" AFTER «on» ON «show list as set» WHEN NOT EXISTS (SELECT 1 FROM given_change) BEGIN
  INSERT INTO given_change (one) VALUES (1);
  INSERT INTO given_touched VALUES ('«show list as table»', «row».id, '«on»', (SELECT count(*) FROM given_round));
  DELETE FROM given_change;
END;
