PERFORM 1 FROM «show set as set» WHERE "«q by»" «show this as hold-values» FOR «show grip as grip»;
«if misses»
«if f.act is "change"»
«if not own»
PERFORM 1 FROM «show set as set» WHERE "«q by»" = NEW."«q value.name»" FOR «show grip as grip»;
«end»
«end»
IF NOT FOUND«if f.act is "change"» AND OLD."«q value.name»" IS DISTINCT FROM NEW."«q value.name»"«end» THEN
  INSERT INTO given_lost (whose, kind, id) VALUES (given_change(), '«show set as table»', «show f as last-row»."«q value.name»");
END IF;
«end»
