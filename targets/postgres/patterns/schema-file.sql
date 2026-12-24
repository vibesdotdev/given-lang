-- Everything at once: psql -d app -f schema.sql

BEGIN;

«if logic.turns.any»
«show own-file»

«end»
«each t in logic.things»
«show t as table-file»

«end»
«if logic.links»
«show refs-file»

«end»
«if logic.me»
«show me-file»

«end»
«each s in logic.sets»
«show s as set-file»

«end»
«each n in logic.numbers»
«show n as number-file»

«end»
«if logic.reacts»
«each t in logic.things»
«if t.single»
«show t as single-file»

«end»
«end»
«end»
«if logic.turns.firsts»
«show waits-file»

«end»
«each r in logic.rules»
«if not r.what.kind is "every"»
«show r as rule-file»

«end»
«end»
«if logic.turns.sought»
«show indexes-file»

«end»
«if logic.turns.takes»
«show settle-file»

«end»
«each b in logic.buttons»
«show b as button-file»

«end»
«each r in logic.rules»
«if r.what.kind is "every"»
«show r as every-file»

«end»
«end»
«each q in logic.questions»
«show q as answer-file»

«end»
COMMIT;
