«know rec "x"»«know set list»
SELECT count(*) INTO there FROM «show list as set» FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
UPDATE given_undone AS e LEFT JOIN «show list as set» AS x ON x.id = at_id SET e.seen = IF(x.id IS NULL, e.now, «show whole»), e.gone = x.id IS NULL AND NOT removes, e.later = IF(removes AND x.id IS NOT NULL, «show whole», NULL) WHERE e.n = at_n;
SET @given_undoes = TRUE;
IF adds OR removes THEN
  «show drops-it»
END IF;
IF removes OR (NOT adds AND NOT there) THEN
  «know at "e.was"»
  «show puts-back»
ELSEIF NOT adds THEN
  «know undoes "yes"»
  «show sets-back»
END IF;
SET @given_undoes = NULL;
