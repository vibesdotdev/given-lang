«know since ""»«know row "e"»
«if watch.alone»
-- What was already wrong before a change is let be.
«else»
-- What was already wrong when this was said is let be, and listed here.
CREATE TABLE «show kept» (id INTEGER PRIMARY KEY);
«end»
DELIMITER //
CREATE PROCEDURE `given_«snake r.name»_holds`(given_since BIGINT)
BEGIN
  IF «show watch as touched» THEN
    «if watch.alone»
    SELECT (EXISTS («show over»)) INTO @given_is;
    IF @given_is THEN
      SELECT (EXISTS (SELECT 1 FROM «show watch.set as set» AS y LEFT JOIN (SELECT e.id, e.was «show watch as first-changes») AS o ON o.id = y.id WHERE «know at "y."»«show is-in»«if per» AND y.`«q per»` IN (SELECT given_one.id FROM («show over») AS given_one (id))«end» AND NOT CASE WHEN o.id IS NULL THEN «know theirs ""»«show shared-before» > «max» ELSE «know at "o.was"»«know row "o"»«show was-in» AND «know theirs "yes"»«show shared-before» > «max» END)) INTO @given_is;
      IF @given_is THEN
        «show no»
      END IF;
    END IF;
    «else»
    «know narrow "yes"»
    SELECT (EXISTS (SELECT 1 FROM («show too-many») AS x WHERE NOT EXISTS (SELECT 1 FROM «show kept» WHERE «show kept».id = x.id))) INTO @given_is;
    IF @given_is THEN
      «show no»
    END IF;
    SELECT (EXISTS (SELECT 1 FROM «show kept»)) INTO @given_is;
    IF @given_is THEN
      «show goes-by-id»SELECT id FROM «show kept» WHERE «if per»«if watch.near»«show kept».id IN (SELECT given_one.id FROM (SELECT id FROM «show watch.set as set» WHERE `«q per»` IN («show sharing») UNION ALL SELECT e.id «show watch as changes») AS given_one (id)) AND «end»«end»NOT EXISTS (SELECT 1 FROM («show too-many») AS x WHERE x.id = «show kept».id)«show and-kept-goes»
    END IF;
    «end»
  END IF;
END //
DELIMITER ;
