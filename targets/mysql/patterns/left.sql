-- Take back one row, whatever it was. What others did to it since that no sentence minds is remembered: seen is how it was found, gone that it
-- was not there, and later what was there instead of what this one removed.
DELIMITER //
CREATE PROCEDURE given_undo(at_n BIGINT)
BEGIN
  DECLARE at_kind VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE at_id, there INTEGER;
  DECLARE adds, removes BOOLEAN;
  DECLARE no INTEGER;
  DECLARE state CHAR(5);
  DECLARE said TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
    SET @given_undoes = NULL;
    IF state = '40001' OR no = 1205 OR @given_tries < 10 THEN
      RESIGNAL;
    END IF;
    SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO @given_is;
    IF @given_is THEN
      «show again»
    END IF;
    -- Someone got around the triggers. That may not stop everyone else for good, so it stays, and this says so.
    ROLLBACK TO SAVEPOINT given_undo;
    UPDATE given_undone SET why = CONCAT('KEPT, as it could not be taken back: ', said), finder = NULL, seen = NULL, n = NULL WHERE n = at_n;
  END;
  SAVEPOINT given_undo;
  SELECT kind, id, was IS NULL, now IS NULL INTO at_kind, at_id, adds, removes FROM given_undone WHERE n = at_n;
  IF «each t in logic.things»at_kind = '«show t.list as table»' THEN
    «show t as takes-back»
«between»
  ELSEIF «end»  END IF;
END //
-- And do it again, as a change like any other.
CREATE PROCEDURE given_redo(at_n BIGINT)
BEGIN
  DECLARE at_kind VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE at_id, asker, there, no INTEGER;
  DECLARE adds, removes, was_gone BOOLEAN;
  DECLARE state CHAR(5);
  DECLARE said TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  SELECT kind, id, who, was IS NULL, now IS NULL, gone INTO at_kind, at_id, asker, adds, removes, was_gone FROM given_undone WHERE n = at_n;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET who = asker, changed = FALSE, within = FALSE WHERE started = CONNECTION_ID();
  SET @given_refused = NULL, @given_statement = NULL;
  SAVEPOINT given_redo;
  BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
      GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
      IF state = '40001' OR no = 1205 THEN
        RESIGNAL; -- it got in someone's way, which says nothing about whether it may be
      END IF;
      SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO @given_is;
      IF @given_is THEN
        «show again»
      END IF;
      ROLLBACK TO SAVEPOINT given_redo;
      UPDATE given_undone SET why = coalesce(@given_refused, said), statement = @given_statement WHERE n = at_n;
    END;
    IF «each t in logic.things»at_kind = '«show t.list as table»' THEN
      «show t as does-again»
«between»
    ELSEIF «end»    END IF;
    CALL given_settle();
  END;
  -- And what others did to it after.
  BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
      GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
      SET @given_undoes = NULL;
      IF state = '40001' OR no = 1205 THEN
        RESIGNAL;
      END IF;
      SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO @given_is;
      IF @given_is THEN
        «show again»
      END IF;
      ROLLBACK TO SAVEPOINT given_after;
      UPDATE given_undone SET why = coalesce(why, CONCAT('What was done to it later could not be done again: ', said)) WHERE n = at_n;
    END;
    SAVEPOINT given_after;
    IF «each t in logic.things»at_kind = '«show t.list as table»' THEN
      «show t as keeps-later»
«between»
    ELSEIF «end»    END IF;
  END;
  DELETE FROM given_undone WHERE n = at_n AND why IS NULL;
  UPDATE given_undone SET finder = NULL, seen = NULL, n = NULL WHERE n = at_n;
END //
-- Everything that was left, once. @given_again is what got in the way, if anything did.
CREATE PROCEDURE given_clear()
BEGIN
  DECLARE at_n, at_whose, mine, one BIGINT;
  DECLARE no INTEGER;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 no = MYSQL_ERRNO;
    SET @given_undoes = NULL;
    ROLLBACK;
    IF no NOT IN (1062, 1205, 1213, 1451, 1452, 1644) THEN
      RESIGNAL;
    END IF;
    SET @given_again = no;
  END;
  SET @given_again = NULL;
  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;
  -- Whoever takes a note has it to do. Someone else who found it too waits here, and then it is gone.
  SELECT max(n) INTO at_n FROM given_changed;
  WHILE at_n IS NOT NULL DO
    SELECT min(whose) INTO at_whose FROM given_changed WHERE n = at_n;
    SELECT count(*) INTO mine FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = at_whose AND n = at_n FOR UPDATE;
    IF mine THEN
      -- Of a change that was stopped halfway only the first is what was asked for. The rest is what that had set off.
      SELECT count(*) INTO one FROM given_changed WHERE whose = at_whose AND n < at_n;
      INSERT INTO given_undone (n, started, who, kind, id, was, now, rest, finder) SELECT n, whose, (SELECT who FROM given_turn WHERE started = at_whose), kind, id, was, now, one > 0, CONNECTION_ID() FROM given_changed WHERE whose = at_whose AND n = at_n;
      DELETE given_changed FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = at_whose AND n = at_n;
      DELETE given_due FROM given_due FORCE INDEX (PRIMARY) WHERE whose = at_whose;
«if logic.turns.whole.lost»
      DELETE given_lost FROM given_lost FORCE INDEX (PRIMARY) WHERE whose = at_whose;
«end»
    END IF;
    SELECT max(n) INTO at_n FROM given_changed WHERE n < at_n;
  END WHILE;
  SELECT min(started) INTO at_whose FROM given_turn;
  WHILE at_whose IS NOT NULL DO
    -- Whoever holds on to theirs is using it.
    SELECT count(*) INTO mine FROM given_turn FORCE INDEX (PRIMARY) WHERE started = at_whose FOR UPDATE SKIP LOCKED;
    IF mine THEN
      DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = at_whose;
    END IF;
    SELECT min(started) INTO at_whose FROM given_turn WHERE started > at_whose;
  END WHILE;
  SELECT max(n) INTO at_n FROM given_undone WHERE finder = CONNECTION_ID();
  IF at_n IS NOT NULL THEN
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
    INSERT INTO given_turn (started) VALUES (CONNECTION_ID());
    WHILE at_n IS NOT NULL DO
      CALL given_undo(at_n);
      SELECT max(n) INTO at_n FROM given_undone WHERE finder = CONNECTION_ID() AND n < at_n;
    END WHILE;
    DELETE given_undone FROM given_undone FORCE INDEX (finder) WHERE finder = CONNECTION_ID() AND rest;
    SELECT min(n) INTO at_n FROM given_undone WHERE finder = CONNECTION_ID();
    WHILE at_n IS NOT NULL DO
      CALL given_redo(at_n);
      SELECT min(n) INTO at_n FROM given_undone WHERE finder = CONNECTION_ID() AND n > at_n;
    END WHILE;
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
  END IF;
  COMMIT;
END //
CREATE PROCEDURE given_clears()
BEGIN
  SET @given_tries = 0;
  REPEAT
    CALL given_clear();
    SET @given_tries = @given_tries + 1;
  UNTIL @given_again IS NULL OR @given_again = 1205 OR @given_tries = 100 END REPEAT;
  SET @given_refused = NULL, @given_statement = NULL;
  IF @given_again IS NOT NULL THEN
    «show again»
  END IF;
END //
DELIMITER ;
