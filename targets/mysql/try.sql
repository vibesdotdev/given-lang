-- Tries what was written on one change after another, as try.sh asks for it in given_try_asked. What the database calls everything is in
-- `names`: see patterns/try-names.json. This runs three times: first what is above the line that says so, then the rest after everything that was
-- written, and then what that says, as only a program that MySQL reads can make a trigger.
SET SESSION group_concat_max_len = 1073741824;
CREATE TABLE given_try_ask AS SELECT CAST(CONVERT(GROUP_CONCAT(part ORDER BY n SEPARATOR '') USING utf8mb4) AS JSON) AS ask FROM given_try_asked;
CREATE TABLE given_try_told AS SELECT ask->>'$.dir' AS dir, CAST(ask->>'$.told' AS JSON) AS names FROM given_try_ask;
CREATE TABLE given_try_cases (n INTEGER PRIMARY KEY, world JSON, me INTEGER, a JSON);
INSERT INTO given_try_cases SELECT x.* FROM given_try_ask, JSON_TABLE(ask, '$.cases[*]' COLUMNS (n FOR ORDINALITY, world JSON PATH '$.world', me INTEGER PATH '$.me', a JSON PATH '$.change')) AS x;
SELECT CONCAT(dir, '/', x.f) FROM given_try_told, JSON_TABLE(names, '$.files[*]' COLUMNS (n FOR ORDINALITY, f TEXT PATH '$')) AS x WHERE x.f IS NOT NULL ORDER BY x.n;
-- And then each of them
SET SESSION group_concat_max_len = 1073741824;
CREATE TABLE given_try_gone (kind VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin, id INTEGER);
-- How each table is emptied, how its rows are put in and got out again, and how everything that is worked out is looked at.
CREATE TABLE given_try_does (step VARCHAR(5), n INTEGER AUTO_INCREMENT PRIMARY KEY, run LONGTEXT) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
DELIMITER //
-- MySQL writes 1.0000000000 where everyone else writes 1.
CREATE FUNCTION given_try_plain(x TEXT CHARACTER SET utf8mb4) RETURNS JSON DETERMINISTIC NO SQL
RETURN CAST(IF(INSTR(x, '.'), TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM x)), x) AS JSON) //
CREATE FUNCTION given_try_said(x JSON) RETURNS LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DETERMINISTIC NO SQL
RETURN IF(CONVERT(JSON_TYPE(x) USING utf8mb4) COLLATE utf8mb4_0900_bin = 'STRING', QUOTE(JSON_UNQUOTE(x)), CAST(x AS CHAR CHARACTER SET utf8mb4)) //
CREATE PROCEDURE given_try_learns()
BEGIN
  DECLARE i INTEGER DEFAULT 0;
  DECLARE all_names, many JSON;
  DECLARE called, name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  SELECT names INTO all_names FROM given_try_told;
  SET many = JSON_KEYS(all_names, '$.tables');
  WHILE i < JSON_LENGTH(many) DO
    SET name = JSON_UNQUOTE(JSON_EXTRACT(many, CONCAT('$[', i, ']'))), i = i + 1;
    SET called = JSON_UNQUOTE(JSON_EXTRACT(all_names, CONCAT('$.tables."', name, '"')));
    INSERT INTO given_try_does (step, run) VALUES ('empty', CONCAT('DELETE FROM `', called, '`'));
    INSERT INTO given_try_does (step, run) SELECT 'fill', CONCAT('INSERT INTO `', called, '` (', GROUP_CONCAT('`', COLUMN_NAME, '`' ORDER BY ORDINAL_POSITION),
        ') SELECT * FROM JSON_TABLE(@given_world, ', QUOTE(CONCAT('$."', name, '"[*]')), ' COLUMNS (',
        GROUP_CONCAT('`', COLUMN_NAME, '` ', COLUMN_TYPE, IF(COLLATION_NAME IS NULL, '', ' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin'), ' PATH ', QUOTE(CONCAT('$."', COLUMN_NAME, '"')) ORDER BY ORDINAL_POSITION), ')) AS x')
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = called;
    INSERT INTO given_try_does (step, run) SELECT 'see', CONCAT('SELECT JSON_SET(@given_out, ', QUOTE(CONCAT('$.world."', name, '"')), ', CAST(CONCAT(''['', coalesce(GROUP_CONCAT(JSON_OBJECT(',
        GROUP_CONCAT(QUOTE(COLUMN_NAME), ', ', CASE WHEN COLUMN_TYPE = 'tinyint(1)' THEN CONCAT('CAST(IF(`', COLUMN_NAME, '`, ''true'', ''false'') AS JSON)') WHEN DATA_TYPE = 'decimal' THEN CONCAT('given_try_plain(`', COLUMN_NAME, '`)') ELSE CONCAT('`', COLUMN_NAME, '`') END ORDER BY ORDINAL_POSITION),
        ') ORDER BY id SEPARATOR '',''), ''''), '']'') AS JSON)) INTO @given_out FROM `', called, '`')
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = called;
    -- New things get the lowest id that nobody has, or had since the change began, as they do for the checker, but for the one that is being tried.
    SELECT CONCAT('CREATE TRIGGER `given_try_', called, '` BEFORE INSERT ON `', called, '` FOR EACH ROW given: BEGIN\n  IF @given_trying THEN LEAVE given; END IF;\n  IF @given_adding = ', QUOTE(name),
      ' THEN SET @given_adding = ''''; LEAVE given; END IF;\n  SET NEW.id = (SELECT min(n) FROM (SELECT 1 AS n UNION SELECT id + 1 FROM (', gone, ') AS y) AS x WHERE n NOT IN (', gone, '));\nEND //\nCREATE TRIGGER `given_try_gone_', called,
      '` BEFORE DELETE ON `', called, '` FOR EACH ROW given: BEGIN\n  IF @given_trying THEN LEAVE given; END IF;\n  INSERT INTO given_try_gone VALUES (', QUOTE(called), ', OLD.id);\nEND //')
      FROM (SELECT CONCAT('SELECT id FROM `', called, '` UNION ALL SELECT id FROM given_try_gone WHERE kind = ', QUOTE(called)) AS gone) AS x;
  END WHILE;
  INSERT INTO given_try_does (step, run) SELECT 'see', CONCAT('SELECT JSON_SET(@given_out, ', QUOTE(CONCAT('$.sets."', k, '"')), ', CAST(CONCAT(''['', coalesce(GROUP_CONCAT(id ORDER BY id SEPARATOR '',''), ''''), '']'') AS JSON)) INTO @given_out FROM `', JSON_UNQUOTE(JSON_EXTRACT(all_names, CONCAT('$.sets."', k, '"'))), '`')
    FROM JSON_TABLE(JSON_KEYS(all_names, '$.sets'), '$[*]' COLUMNS (k TEXT PATH '$')) AS x;
  INSERT INTO given_try_does (step, run) SELECT 'see', CONCAT('SELECT JSON_SET(@given_out, ', QUOTE(CONCAT('$.numbers."', k, '"')), ', given_try_plain(value)) INTO @given_out FROM `', JSON_UNQUOTE(JSON_EXTRACT(all_names, CONCAT('$.numbers."', k, '"'))), '`')
    FROM JSON_TABLE(JSON_KEYS(all_names, '$.numbers'), '$[*]' COLUMNS (k TEXT PATH '$')) AS x;
  INSERT INTO given_try_does (step, run) SELECT 'learn', 'CALL given_learn()' FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'given_learn';
END //

-- What is asked for, as anyone would write it.
CREATE FUNCTION given_try_asks(names JSON, a JSON) RETURNS LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DETERMINISTIC NO SQL
BEGIN
  DECLARE name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DEFAULT JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.tables."', a->>'$.set', '"')));
  DECLARE does VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DEFAULT a->>'$.do';
  DECLARE some TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE out_ LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  CASE does
    WHEN 'add' THEN
      SELECT CONCAT('INSERT INTO `', name, '` (', GROUP_CONCAT('`', k, '`' ORDER BY n), ') VALUES (', GROUP_CONCAT(given_try_said(JSON_EXTRACT(a, CONCAT('$.row."', k, '"'))) ORDER BY n), ')') INTO out_
        FROM JSON_TABLE(JSON_KEYS(a, '$.row'), '$[*]' COLUMNS (n FOR ORDINALITY, k TEXT PATH '$')) AS x;
    WHEN 'remove' THEN SET out_ = CONCAT('DELETE FROM `', name, '` WHERE id = ', a->'$.id');
    WHEN 'set' THEN
      SELECT CONCAT('UPDATE `', name, '` SET ', GROUP_CONCAT('`', k, '` = ', given_try_said(JSON_EXTRACT(a, CONCAT('$.with."', k, '"')))), ' WHERE id = ', a->'$.id') INTO out_
        FROM JSON_TABLE(JSON_KEYS(a, '$.with'), '$[*]' COLUMNS (k TEXT PATH '$')) AS x;
    WHEN 'answer' THEN
      SET some = CONCAT('$.answers."', a->>'$.set', '"');
      SELECT CONCAT('CALL `', JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT(some, '.called'))), '`(', a->'$.id', ', ', GROUP_CONCAT(given_try_said(coalesce(JSON_EXTRACT(a, CONCAT('$.with."', k, '"')), blank)) ORDER BY n), ')') INTO out_
        FROM JSON_TABLE(JSON_EXTRACT(names, CONCAT(some, '.takes')), '$[*]' COLUMNS (n FOR ORDINALITY, k TEXT PATH '$.name', blank JSON PATH '$.blank')) AS x;
    WHEN 'tick' THEN SET out_ = CONCAT('CALL `', JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.everys[', a->'$.every', ']'))), '`()');
    ELSE SET out_ = CONCAT('CALL `', JSON_UNQUOTE(JSON_EXTRACT(names, CONCAT('$.buttons[', a->'$.button', ']'))), '`(', coalesce(a->'$.id', ''), ')');
  END CASE;
  RETURN out_;
END //

CREATE PROCEDURE given_try_run(run LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  SET @given_run = run;
  PREPARE given_run FROM @given_run;
  EXECUTE given_run;
  DEALLOCATE PREPARE given_run;
END //
CREATE PROCEDURE given_try_steps(which VARCHAR(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE at INTEGER;
  DECLARE it LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  SELECT min(n) INTO at FROM given_try_does WHERE step = which;
  WHILE at IS NOT NULL DO
    SELECT run INTO it FROM given_try_does WHERE n = at;
    CALL given_try_run(it);
    SELECT min(n) INTO at FROM given_try_does WHERE step = which AND n > at;
  END WHILE;
END //
CREATE PROCEDURE given_try_starts(who INTEGER)
BEGIN
  IF @given_starts IS NOT NULL THEN CALL given_try_run(CONCAT('CALL given_start(', IF(@given_starts = 'nobody', '', IF(who = 0, 'NULL', who)), ')')); END IF;
END //
CREATE PROCEDURE given_try_change(who INTEGER, run LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 @given_said = MESSAGE_TEXT;
    ROLLBACK;
    SET @given_no = coalesce(@given_refused, @given_said);
  END;
  CALL given_try_starts(who);
  CALL given_try_run(run);
  IF @given_starts IS NOT NULL THEN CALL given_try_run('CALL given_finish()'); END IF;
END //
CREATE PROCEDURE given_try(at INTEGER)
BEGIN
  DECLARE who INTEGER;
  DECLARE its JSON;
  SET @given_trying = 1, @given_no = NULL, @given_refused = NULL, @given_out = JSON_OBJECT('world', JSON_OBJECT(), 'sets', JSON_OBJECT(), 'numbers', JSON_OBJECT());
  SELECT world, me, a INTO @given_world, who, its FROM given_try_cases WHERE n = at;
  SET foreign_key_checks = 0;
  CALL given_try_steps('empty');
  CALL given_try_steps('fill');
  CALL given_try_steps('learn');
  SET foreign_key_checks = 1, @given_trying = NULL, @given_adding = IF(its->'$.do' = CAST('"add"' AS JSON), its->>'$.set', '');
  DELETE FROM given_try_gone; -- what a change before this one removed is not gone since this one began
  CALL given_try_change(who, given_try_asks(@given_names, its));
  -- What "mine" is depends on who is looking.
  CALL given_try_starts(who);
  CALL given_try_steps('see');
  ROLLBACK;
  SELECT CAST(IF(@given_no IS NULL, @given_out, JSON_SET(@given_out, '$.refused', CONVERT(@given_no USING utf8mb4))) AS CHAR);
END //
DELIMITER ;
SELECT 'DELIMITER //';
CALL given_try_learns();
SELECT 'DELIMITER ;\nSET NAMES utf8mb4 COLLATE utf8mb4_0900_bin;\nSET SESSION group_concat_max_len = 1073741824;\nSET autocommit = 0;\nSELECT names, names->>''$.starts'' INTO @given_names, @given_starts FROM given_try_told;\nSET @given_starts = NULLIF(@given_starts, ''null'');';
SELECT CONCAT('CALL given_try(', n, ');') FROM given_try_cases ORDER BY n;
