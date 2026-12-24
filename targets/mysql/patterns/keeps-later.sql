SELECT count(*) INTO there FROM «show list as set» FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
SET @given_undoes = TRUE;
IF was_gone AND (SELECT why IS NULL FROM given_undone WHERE n = at_n) THEN
  «show drops-it»
ELSEIF NOT there AND (SELECT later IS NOT NULL FROM given_undone WHERE n = at_n) THEN
  «know at "e.later"»
  «show puts-back»
  UPDATE given_undone SET later = NULL WHERE n = at_n;
END IF;
SET @given_undoes = NULL;
