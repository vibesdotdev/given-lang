«know it which.one»«know self ""»«if act is "add"»«know at "NEW."»«else»«know at "OLD."»«end»
CREATE TRIGGER "given_«snake r.name»" BEFORE «if act is "add"»INSERT«else if act is "remove"»DELETE«else»UPDATE«end» ON «show set as set»
WHEN «if act is "change"»(«if field»OLD."«q field»" IS NOT NEW."«q field»"«else»«show changed»«end») AND «end»NOT («show which.so as expr») BEGIN
  SELECT RAISE(ABORT, '«t r.told»');
END;
