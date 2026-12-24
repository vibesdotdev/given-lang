-- Tries what was generated for MySQL on one change after another. `names` has what the database calls
-- everything, and how to put each table's rows in and get them out again.

DELIMITER //
CREATE PROCEDURE given_try_run(run LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  SET @given_run = run;
  PREPARE given_run FROM @given_run;
  EXECUTE given_run;
  DEALLOCATE PREPARE given_run;
END //

CREATE PROCEDURE given_try_change(names JSON, me INTEGER, a JSON, inputs LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 @given_said = MESSAGE_TEXT;
    ROLLBACK;
    SET @given_no = coalesce(@given_refused, @given_said);
  END;
  IF CHAR_LENGTH(names->>'$.start') > 0 THEN CALL given_try_run(REPLACE(names->>'$.start', '?', IF(me = 0, 'NULL', me))); END IF;
  CALL given_try_run(inputs);
  IF CHAR_LENGTH(names->>'$.start') > 0 THEN CALL given_try_run('CALL given_finish()'); END IF;
END //

CREATE PROCEDURE given_try(names JSON, world JSON, me INTEGER, a JSON, run LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE i INTEGER DEFAULT 0;
  SET SESSION group_concat_max_len = 1000000;
  SET @given_trying = 1, @given_no = NULL, @given_refused = NULL, @given_out = JSON_OBJECT('world', JSON_OBJECT(), 'sets', JSON_OBJECT(), 'numbers', JSON_OBJECT());
  SET foreign_key_checks = 0;
  WHILE i < JSON_LENGTH(names->'$.empty') DO CALL given_try_run(JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.empty[', i, ']')))); SET i = i + 1; END WHILE;
  SET @given_world = world, i = 0;
  WHILE i < JSON_LENGTH(names->'$.fill') DO CALL given_try_run(JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.fill[', i, ']')))); SET i = i + 1; END WHILE;
  IF names->'$.learns' = TRUE THEN CALL given_try_run('CALL given_learn()'); END IF;
  SET foreign_key_checks = 1, @given_trying = NULL, @given_adding = IF(a->'$.do' = CAST('"add"' AS JSON), a->>'$.set', '');
  DELETE FROM given_try_gone; -- what a change before this one removed is not gone since this one began
  CALL given_try_change(names, me, a, run);
  -- What "mine" is depends on who is looking.
  IF CHAR_LENGTH(names->>'$.start') > 0 THEN CALL given_try_run(REPLACE(names->>'$.start', '?', IF(me = 0, 'NULL', me))); END IF;
  SET i = 0;
  WHILE i < JSON_LENGTH(names->'$.see') DO CALL given_try_run(JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.see[', i, ']')))); SET i = i + 1; END WHILE;
  ROLLBACK;
  SELECT CAST(IF(@given_no IS NULL, @given_out, JSON_SET(@given_out, '$.refused', CONVERT(@given_no USING utf8mb4))) AS CHAR);
END //
DELIMITER ;
