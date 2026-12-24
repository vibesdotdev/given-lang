«know it which.one»«know self ""»«know noted ""»«if act is "add"»«know at "NEW."»«else»«know at "OLD."»«end»
CREATE FUNCTION "given_«snake r.name»"() RETURNS trigger LANGUAGE plpgsql«if settled» SET jit = off«else if which.asks» SET jit = off«end» AS $given$
#variable_conflict use_column
BEGIN
  IF «if act is "change"»(«if field»OLD."«q field»" IS DISTINCT FROM NEW."«q field»"«else»«show changed»«end») AND «end»NOT («show which.so as expr») THEN
    «show no»
  END IF;
  RETURN «if act is "remove"»OLD«else»NEW«end»;
END $given$;
CREATE TRIGGER "given_«snake r.name»" BEFORE «show act as event» ON «show set as set» FOR EACH ROW EXECUTE FUNCTION "given_«snake r.name»"();
