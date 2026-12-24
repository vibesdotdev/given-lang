«know act "add"»
«show watched-first»
DELIMITER //
CREATE TRIGGER `given_changes_«show set as table»_insert` AFTER INSERT ON «show set as set» FOR EACH ROW
«show row-begins»
  CALL given_takes_turn();
  «if adds»
  INSERT INTO given_changed (whose, kind, id, was, now) VALUES (CONNECTION_ID(), '«show set as table»', NEW.id, NULL, «know rec "NEW"»«show whole»);
  «show has-changed»
  «else»
  IF @given_within THEN
    INSERT INTO given_changed (whose, kind, id, was, now, quiet) VALUES (CONNECTION_ID(), '«show set as table»', NEW.id, NULL, «know rec "NEW"»«show whole», TRUE);
    «show has-changed»
  END IF;
  «end»
END //
DELIMITER ;
«know act "change"»
«show watched-first»
«if moved»
DELIMITER //
CREATE TRIGGER `given_changes_«show set as table»_update` AFTER UPDATE ON «show set as set» FOR EACH ROW
«show row-begins»
  IF «each x in moved»«show differs»«between» OR «end» THEN
    CALL given_takes_turn();
    INSERT INTO given_changed (whose, kind, id, was, now) VALUES (CONNECTION_ID(), '«show set as table»', NEW.id, «know rec "OLD"»«show whole», «know rec "NEW"»«show whole»);
    «show has-changed»
  END IF;
END //
DELIMITER ;
«end»
«know act "remove"»
«show watched-first»
«if removes»
DELIMITER //
CREATE TRIGGER `given_changes_«show set as table»_delete` AFTER DELETE ON «show set as set» FOR EACH ROW
«show row-begins»
  CALL given_takes_turn();
  INSERT INTO given_changed (whose, kind, id, was, now) VALUES (CONNECTION_ID(), '«show set as table»', OLD.id, «know rec "OLD"»«show whole», NULL);
  «show has-changed»
END //
DELIMITER ;
«end»
