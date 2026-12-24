«know self ""»«know noted ""»«know row "e"»«know since "yes"»«know asks "given_me()"»
«if logic.turns.whole.lasts»
DELIMITER //
CREATE PROCEDURE `given_locks`(given_since BIGINT)
BEGIN
  «if logic.turns.whole.asks»
  SET @given_wanted = JSON_ARRAY();
  «end»
  «each w in logic.turns.whole.things»
  «if w.late»
  «know noted w.columns»«know at "e.now"»
  IF JSON_CONTAINS_PATH(@given_kinds, 'one', '$."«show w.set as table»"') THEN
    «each y in w.stays»
    SELECT JSON_ARRAYAGG(x.id) INTO @given_held FROM (SELECT DISTINCT «show y as own» AS value «show w as changes»«show y.when as and-when» AND e.now IS NOT NULL) AS v STRAIGHT_JOIN «show y.set as set» AS x FORCE INDEX (PRIMARY) ON x.id = v.value FOR SHARE OF x;
    INSERT IGNORE INTO given_lost (whose, kind, id) SELECT CONNECTION_ID(), '«show y.set as table»', «show y as own» «show w as changes»«show y.when as and-when» AND e.now IS NOT NULL AND «show y as own» IS NOT NULL AND NOT coalesce(«show y as own» MEMBER OF (@given_held), FALSE);
    «end»
    «each h in w.holds»
    SELECT count(*) INTO @given_seen FROM (SELECT DISTINCT y.value FROM («if h.value.kind is "its"»«know at "e.was"»«show h as held-values» UNION ALL «end»«know at "e.now"»«show h as held-values») AS y (value) WHERE y.value IS NOT NULL) AS v STRAIGHT_JOIN «show h.set as set» AS x FORCE INDEX («show h as index-by») ON x.`«q h.by»` = v.value FOR «show h.grip as grip» OF x;
    «end»
    «if w.needs»
    SELECT JSON_MERGE_PRESERVE(@given_wanted, coalesce(JSON_ARRAYAGG(JSON_ARRAY(
      «each n in w.needs»«if n.value»«if n.value.kind is "its"»«know at "e.was"»«show n as row-slot»,
      «end»«end»«know at "e.now"»«show n as row-slot»«between»,
      «end»)), JSON_ARRAY())) INTO @given_wanted «show w as changes»;
    «end»
  END IF;
  «end»
  «end»
  «if logic.turns.whole.asks»
  IF JSON_LENGTH(@given_wanted) > 0 THEN
    CALL given_wait(@given_wanted, FALSE);
  END IF;
  «end»
END //
DELIMITER ;
«end»
-- Act on what was changed, and on what that changed, and then see that nothing refuses it.
DELIMITER //
CREATE PROCEDURE given_settle()
BEGIN
  DECLARE rounds INTEGER DEFAULT 0;
  DECLARE given_since, last BIGINT DEFAULT 0;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET within = TRUE WHERE started = CONNECTION_ID();
  SELECT max(n), JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO last, @given_kinds FROM given_changed WHERE whose = CONNECTION_ID();
  WHILE last IS NOT NULL DO
    SET rounds = rounds + 1;
    IF rounds > 1000 THEN
      CALL given_refuse('These sentences keep setting each other off.', NULL);
    END IF;
    «if logic.turns.whole.lasts»
    CALL `given_locks`(given_since);
    «end»
    «if logic.turns.acts»
    «each r in logic.held»
    «if r.what.kind is "when"»
    CALL `given_«snake r.name»_notes`(given_since);
    «end»
    «end»
    SELECT (EXISTS (SELECT 1 FROM given_due WHERE whose = CONNECTION_ID())) INTO @given_is;
    IF @given_is THEN
      «each r in logic.held»
      «if r.what.kind is "when"»
      CALL `given_«snake r.name»_happens`();
      «end»
      «end»
    END IF;
    «end»
    SET given_since = last;
    SELECT max(n), JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO last, @given_kinds FROM given_changed WHERE whose = CONNECTION_ID() AND n > given_since;
  END WHILE;
  IF given_since > 0 THEN
    SET given_since = 0;
    SELECT JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO @given_kinds FROM given_changed WHERE whose = CONNECTION_ID();
    «each r in logic.held»
    «show r.what as holds-still»
    «end»
    «each w in logic.turns.whole.things»
    «each k in logic.links»
    «if k.set.thing is w.set.thing»
    SELECT (JSON_CONTAINS_PATH(@given_kinds, 'one', '$."«show k.set as table»"') AND EXISTS (SELECT 1 FROM given_changed AS e STRAIGHT_JOIN «show k.set as set» AS x ON x.id = e.id WHERE e.whose = CONNECTION_ID() AND e.kind = '«show k.set as table»' AND NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x.`«q k.field»`))) INTO @given_is;
    IF @given_is THEN
      «show k as no-link»
    END IF;
    SELECT (JSON_CONTAINS_PATH(@given_kinds, 'one', '$."«show k.to as table»"') AND EXISTS (SELECT 1 FROM given_changed AS e STRAIGHT_JOIN «show k.set as set» AS x ON x.`«q k.field»` = e.id WHERE e.whose = CONNECTION_ID() AND e.kind = '«show k.to as table»' AND e.now IS NULL AND NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x.`«q k.field»`))) INTO @given_is;
    IF @given_is THEN
      «show k as no-link»
    END IF;
    «end»
    «end»
    «end»
    «each w in logic.turns.whole.lost»
    SELECT (EXISTS (SELECT 1 FROM given_lost AS l WHERE l.whose = CONNECTION_ID() AND l.kind = '«show w.set as table»' AND (EXISTS (SELECT 1 FROM «show w.set as set» AS x WHERE x.id = l.id)«each b in w.by» OR EXISTS (SELECT 1 FROM «show b.set as set» AS x WHERE x.`«q b.field»` = l.id)«end») AND NOT EXISTS (SELECT 1 FROM given_changed AS e WHERE e.whose = CONNECTION_ID() AND e.kind = '«show w.set as table»' AND e.was IS NULL AND e.id = l.id))) INTO @given_is;
    IF @given_is THEN
      «show again»
    END IF;
    «end»
    DELETE given_changed FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = CONNECTION_ID();
  END IF;
  «if logic.turns.whole.lost»
  DELETE given_lost FROM given_lost FORCE INDEX (PRIMARY) WHERE whose = CONNECTION_ID();
  «end»
  -- What someone else left behind is not kept for sure yet, so nothing may be based on it.
  SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO last;
  IF last > 0 THEN
    «show again»
  END IF;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET changed = FALSE, within = FALSE WHERE started = CONNECTION_ID();
END //
CREATE PROCEDURE given_finish()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  CALL given_here();
  CALL given_settle();
  DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
  COMMIT;
END //
DELIMITER ;
«show left»
«each w in logic.turns.whole.things»
«if w.watched»
«show w as watched»
«end»
«end»
«if logic.turns.learns»

-- Run this after putting rows in some other way: nothing reacts to what is there already.
DELIMITER //
CREATE PROCEDURE `given_learn`()
BEGIN
  «each r in logic.held»
  «show r.what as learned»
  «end»
END //
DELIMITER ;
CALL `given_learn`();
«end»
