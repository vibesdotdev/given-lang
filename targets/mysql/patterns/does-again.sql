SELECT count(*) INTO there FROM «show list as set» FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
IF NOT adds AND NOT there THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'What it changed is not there any more.';
END IF;
IF adds THEN
  «know at "e.seen"»
  «show puts-back»
ELSEIF removes THEN
  «show drops-it»
ELSE
  «know undoes ""»
  «show sets-back»
END IF;
