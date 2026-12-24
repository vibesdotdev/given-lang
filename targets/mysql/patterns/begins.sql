DECLARE EXIT HANDLER FOR SQLEXCEPTION
BEGIN
  ROLLBACK; -- or half of it could be kept
  RESIGNAL;
END;
CALL given_here();
CALL given_takes_turn();
