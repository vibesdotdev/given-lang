CREATE TRIGGER "given_after_«show list as table»_«lower on»" AFTER «on» ON «show list as set» BEGIN
  «each r in logic.rules»
  «show r.what as listed»
  «end»
  «each r in logic.rules»
  «show r.what as acted»
  «end»
END;
