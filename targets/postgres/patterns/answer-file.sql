-- «said»
-- Something else has to ask. What is still waiting for an answer: SELECT * FROM «show set as set» WHERE answer = 'waiting'
CREATE FUNCTION "answer_«show set as table»"(given_id integer«each g in gives», given_«snake g» «show g as given-type»«end», given_answer text) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  UPDATE «show set as set» SET «each g in gives»"«q g»" = given_«snake g», «end»"answer" = given_answer WHERE id = given_id;
END $given$;
