«know since ""»«know row "e"»
«if not watch.alone»
-- What was already wrong when this was said is let be, and listed here.
CREATE TABLE «show kept» (id INTEGER PRIMARY KEY);
«end»
DELIMITER //
CREATE PROCEDURE `given_«snake r.name»_holds`(given_since BIGINT)
BEGIN
  IF «show watch as touched» THEN
    «if watch.alone»
    SELECT (EXISTS (SELECT 1 FROM (SELECT e.id, e.was «show watch as first-changes») AS e JOIN «show watch.set as set» AS x ON x.id = e.id WHERE «know at "x."»«show is-in» AND NOT coalesce(«know at "e.was"»«show was-in», FALSE))) INTO @given_is;
    IF @given_is THEN
      «show no»
    END IF;
    «else»
    SELECT (EXISTS (SELECT 1 FROM (SELECT id «show which as rows») AS x WHERE «if watch.near»x.id IN («show near») AND «end»NOT EXISTS (SELECT 1 FROM «show kept» WHERE «show kept».id = x.id))) INTO @given_is;
    IF @given_is THEN
      «show no»
    END IF;
    SELECT (EXISTS (SELECT 1 FROM «show kept»)) INTO @given_is;
    IF @given_is THEN
      «show goes-by-id»SELECT id FROM «show kept» WHERE «if watch.near»«show kept».id IN («show near») AND «end»NOT EXISTS (SELECT 1 FROM (SELECT id «show which as rows») AS x WHERE x.id = «show kept».id)«show and-kept-goes»
    END IF;
    «end»
  END IF;
END //
DELIMITER ;
