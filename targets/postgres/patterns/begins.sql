«if logic.turns.takes»
IF «show has-changed» AND «show alone» THEN
  PERFORM given_settle();
END IF;
PERFORM set_config('given.within', 'yes', TRUE);
«end»
