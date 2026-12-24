SET NAMES utf8mb4 COLLATE utf8mb4_0900_bin;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
«if logic.things»

DELIMITER //
CREATE PROCEDURE given_refuse(why TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin, statement VARCHAR(255) CHARACTER SET utf8mb4)
BEGIN
  DECLARE short VARCHAR(128) CHARACTER SET utf8mb4 DEFAULT IF(CHAR_LENGTH(why) > 128, CONCAT(LEFT(why, 125), '...'), why);
«if logic.acts»
  DECLARE others INTEGER;
  -- What someone else left behind may be why. It is not kept for sure yet, so nobody is refused for it.
  SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO others;
  IF others > 0 THEN
    «show again»
  END IF;
«end»
  SET @given_refused = why, @given_statement = statement;
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = short;
END //
DELIMITER ;
«end»
«if logic.acts»

-- A change is made like this:
--   CALL given_start(«if logic.me»4«end»); ...one INSERT, UPDATE, DELETE or CALL...; CALL given_finish();
«if logic.me»
-- where 4 is who is asking, or NULL for nobody.
«end»
-- To keep several together, put CALL given_next(); between them. Each is judged by what the one before it set off, so a second row that is
-- changed without that is refused, also when one statement changes both.
-- If any of it fails, ROLLBACK. When a sentence refused it, @given_refused is what to tell whoever asked, and @given_statement is the number of
-- that sentence. The error says the same, but MySQL cuts it off after 128 characters, and has a ? for each it needs 4 bytes for.
-- Each connection that is making a change. Nobody else sees that until the change is kept, when it is gone again. changed: something is
-- still to be acted on. within: a button and the like, or what a sentence sets off, is doing several things as one.
CREATE TABLE given_turn (started BIGINT UNSIGNED PRIMARY KEY, who INTEGER, changed BOOLEAN NOT NULL DEFAULT FALSE, within BOOLEAN NOT NULL DEFAULT FALSE);
-- What each of them has changed, as it was and as it is, and what is to be acted on. A quiet one no sentence minds, but it does say that
-- what is changed or removed next wasn't there before.
CREATE TABLE given_changed (whose BIGINT UNSIGNED NOT NULL, n BIGINT NOT NULL AUTO_INCREMENT, kind VARCHAR(64) NOT NULL, id INTEGER NOT NULL, was JSON, now JSON, quiet BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY (whose, n), KEY (n)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
CREATE TABLE given_due (whose BIGINT UNSIGNED, rule VARCHAR(64), id INTEGER, was JSON NOT NULL, PRIMARY KEY (whose, rule, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What a COMMIT kept without given_finish, and a sentence then refused, so that it was put back as it was. why says which. later is what had
-- its id by then, and isn't kept either. Look here if something is missing. Nothing else uses it, so it can be emptied.
CREATE TABLE given_undone (nr BIGINT AUTO_INCREMENT PRIMARY KEY, happened TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, started BIGINT UNSIGNED, who INTEGER, kind VARCHAR(64), id INTEGER, was JSON, now JSON, why TEXT, statement VARCHAR(255), later JSON,
  n BIGINT UNIQUE, seen JSON, gone BOOLEAN NOT NULL DEFAULT FALSE, rest BOOLEAN NOT NULL DEFAULT FALSE, finder BIGINT UNSIGNED, KEY (finder, n)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What was pointed at but wasn't there when that mattered.
CREATE TABLE given_lost (whose BIGINT UNSIGNED, kind VARCHAR(64), id INTEGER, PRIMARY KEY (whose, kind, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What changes wait for: a table, or the rows of one that have a value somewhere, as two numbers. They are taken in the order of
-- those, and kept until the change is. Two values can come to the same number, which only makes them wait once in a while.
CREATE TABLE given_lock (family INTEGER, slot INTEGER, n BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (family, slot));
«if logic.turns.whole.numbers»
«show numbers-to-wait-for»
«end»
DELIMITER //
-- A statement goes on seeing everything as it was when it first looked. In the middle of one, what was waited for may have been
-- changed since, and then what is looked at here would be out of date. The count of those who had it before says so.
CREATE PROCEDURE given_wait(given_wanted JSON, amid BOOLEAN)
BEGIN
  DECLARE done BOOLEAN DEFAULT FALSE;
  DECLARE at_family, at_slot INTEGER;
  DECLARE latest, seen BIGINT;
  DECLARE wanted CURSOR FOR SELECT DISTINCT x.family, x.slot FROM JSON_TABLE(given_wanted, '$[*][*]' COLUMNS (family INTEGER PATH '$[0]', slot INTEGER PATH '$[1]')) AS x WHERE x.slot IS NOT NULL ORDER BY x.family, x.slot;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
  SET latest = 0, seen = 0;
  OPEN wanted;
  waits: LOOP
    FETCH wanted INTO at_family, at_slot;
    IF done THEN LEAVE waits; END IF;
    SELECT latest + n INTO latest FROM given_lock FORCE INDEX (PRIMARY) WHERE family = at_family AND slot = at_slot FOR UPDATE;
  END LOOP;
  CLOSE wanted;
  SET done = FALSE;
  OPEN wanted;
  counts: LOOP
    FETCH wanted INTO at_family, at_slot;
    IF done THEN LEAVE counts; END IF;
    IF amid THEN
      SELECT seen + n INTO seen FROM given_lock WHERE family = at_family AND slot = at_slot;
    END IF;
    UPDATE given_lock FORCE INDEX (PRIMARY) SET n = n + 1 WHERE family = at_family AND slot = at_slot;
  END LOOP;
  CLOSE wanted;
  IF amid AND seen <> latest THEN
    «show again»
  END IF;
END //
CREATE PROCEDURE given_start(«if logic.me»given_who INTEGER«end»)
BEGIN
  DECLARE others INTEGER;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  -- One that was started here and never finished did not happen.
  SELECT count(*) INTO others FROM given_turn WHERE started = CONNECTION_ID();
  IF others > 0 THEN
    ROLLBACK;
  END IF;
  COMMIT; -- of anything else, as START TRANSACTION would do
  SET @given_undoes = NULL;
  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;
  -- One that can be seen was kept by a COMMIT without being finished. Whoever is still at work can't be seen.
  SELECT EXISTS (SELECT 1 FROM given_changed) OR EXISTS (SELECT 1 FROM given_turn) INTO others;
  IF others > 0 THEN
    ROLLBACK;
    CALL given_clears();
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
  END IF;
  SET @given_refused = NULL, @given_statement = NULL;
  INSERT INTO given_turn (started«if logic.me», who«end») VALUES (CONNECTION_ID()«if logic.me», given_who«end»);
  SAVEPOINT given_turn; -- gone as soon as anything is kept, which is how given_here knows
END //
CREATE PROCEDURE given_needs_start()
BEGIN
  DECLARE mine INTEGER;
  SELECT count(*) INTO mine FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE; -- looks at it as it is now, and leaves what else this statement sees alone
  IF mine = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Make this change between CALL given_start(«if logic.me»who«end») and CALL given_finish().';
  END IF;
END //
-- Is this still what given_start began, or was there a COMMIT since, or something that does the same, like CREATE TABLE?
CREATE PROCEDURE given_here()
BEGIN
  DECLARE here BOOLEAN DEFAULT TRUE;
  CALL given_needs_start();
  BEGIN
    DECLARE CONTINUE HANDLER FOR 1305 SET here = FALSE;
    RELEASE SAVEPOINT given_turn;
  END;
  IF NOT here THEN
    ROLLBACK;
    CALL given_clears();
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'There was a COMMIT before this, so that was kept by itself. If it is not there, see given_undone.';
  END IF;
  SAVEPOINT given_turn;
END //
CREATE PROCEDURE given_takes_turn()
BEGIN
  DECLARE mine, waiting INTEGER;
  SELECT count(*), max(changed AND NOT within), max(within) INTO mine, waiting, @given_within FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE;
  IF mine = 0 THEN
    CALL given_needs_start();
  END IF;
  IF waiting THEN
    CALL given_refuse('Only one row is changed at a time. CALL given_next(); before the next one.', NULL);
  END IF;
END //
CREATE PROCEDURE given_next()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  CALL given_here();
  CALL given_settle();
END //
DELIMITER ;
«end»
