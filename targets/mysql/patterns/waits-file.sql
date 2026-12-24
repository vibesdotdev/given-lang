«know noted ""»«know self ""»
«each w in logic.turns.whole.things»
«each f in w.first»
«know asks "@given_by"»
DELIMITER //
CREATE TRIGGER `given_locks_«show f.act as small»_«show w.set as table»` BEFORE «show f.act as event» ON «show w.set as set» FOR EACH ROW
«show row-begins»
  «if f.asker»
  SET @given_by = (SELECT who FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE);
  «end»
  «each h in f.holds»
  «know rec "x"»«know set h.set»
  IF «show h.when as moves» THEN
    SELECT CAST(JSON_OBJECTAGG(id, «show whole») AS CHAR) INTO @given_seen FROM «show set as set» AS x WHERE id IN («if h.own»NEW.`«q h.value.name»`«else»«show h as its-values»«end») FOR SHARE;
    «if h.looks»
    SELECT CAST(JSON_OBJECTAGG(id, «show whole») AS CHAR) INTO @given_was FROM «show set as set» AS x WHERE id IN («if h.own»NEW.`«q h.value.name»`«else»«show h as its-values»«end»);
    IF NOT (@given_seen <=> @given_was) THEN
      «show again»
    END IF;
    «if h.own»
    IF @given_seen IS NULL THEN
      INSERT IGNORE INTO given_lost (whose, kind, id) VALUES (CONNECTION_ID(), '«show set as table»', NEW.`«q h.value.name»`);
    END IF;
    «end»
    «end»
  END IF;
  «end»
  «if f.needs»
  CALL given_wait(JSON_ARRAY(JSON_ARRAY(«each n in f.needs»«show n as slots»«between», «end»)), TRUE);
  «end»
END //
DELIMITER ;
«end»
«end»
