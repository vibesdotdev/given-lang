-- «said»
-- Something else has to ask. What is still waiting for an answer: SELECT * FROM «show set as set» WHERE answer = 'waiting'
DELIMITER //
CREATE PROCEDURE `answer_«show set as table»`(given_id INTEGER«each t in logic.things»«if t.name is set.thing»«each g in gives»«each f in t.fields»«if f.name is g», given_«snake g» «show f as spelled»«end»«end»«end»«each f in t.fields»«if f.name is "answer"», given_answer «show f as spelled»«end»«end»«end»«end»)
BEGIN
  «show begins»
  UPDATE «show set as set» SET «each g in gives»`«q g»` = given_«snake g», «end»`answer` = given_answer WHERE id = given_id;
END //
DELIMITER ;
