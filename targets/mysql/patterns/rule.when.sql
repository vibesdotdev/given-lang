«know since "yes"»«know row "e"»
«if not watch.alone»
-- Who is in it, as of the last time this was looked at.
CREATE TABLE «show kept» (id INTEGER PRIMARY KEY«if not added», was JSON NOT NULL«end»);
«end»
DELIMITER //
CREATE PROCEDURE `given_«snake r.name»_notes`(given_since BIGINT)
BEGIN
  IF «show watch as touched» THEN
    «show this as notes»
  END IF;
END //
DELIMITER ;
DELIMITER //
CREATE PROCEDURE `given_«snake r.name»_happens`()
BEGIN
  «know set watch.set»
  «show set as declares»
  SELECT min(id) INTO it_id «show is-due»;
  WHILE it_id IS NOT NULL DO
    «each t in logic.things»
    «if t.name is set.thing»
    «if t.fields»
    SELECT «each f in t.fields»was->>'$."«t f.name»"'«between», «end» INTO «each f in t.fields»`it_«q f.name»`«between», «end» «show is-due» AND id = it_id;
    «end»
    «end»
    «end»
    DELETE given_due FROM given_due FORCE INDEX (PRIMARY) WHERE whose = CONNECTION_ID() AND rule = 'given_«snake r.name»' AND id = it_id;
    «know it one»«know self ""»«know at "it"»«know noted ""»
    «if so»
    «if asks»
    SELECT («show so as expr before and») INTO @given_is;
    IF @given_is THEN
    «else»
    IF «show so as expr before and» THEN
    «end»
      «each e in does»
      «show e as effect»
      «end»
    END IF;
    «else»
    «each e in does»
    «show e as effect»
    «end»
    «end»
    SELECT min(id) INTO it_id «show is-due»;
  END WHILE;
END //
DELIMITER ;
