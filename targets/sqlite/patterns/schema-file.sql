-- Everything at once: sqlite3 app.db < schema.sql

BEGIN;

«show own-file»
«each t in logic.things»

«show t as table-file»
«end»
«each t in logic.things»
«if t.each»

«show t as add-file»
«end»
«end»
«each s in logic.sets»

«show s as set-file»
«end»
«each n in logic.numbers»

«show n as number-file»
«end»
«if logic.reacts»
«each t in logic.things»

«show t as ready-file»
«end»
«end»
«each r in logic.held»

«show r as rule-file»
«end»
«each t in logic.things»
«if t.shut»

«show t as door-file»
«end»
«end»
«if logic.reacts»

«show rounds-file»
«end»
«each t in logic.things»
«if t.decides»

«show t as after-file»
«end»
«end»
«if logic.refuses»

«show refused-file»
«end»

COMMIT;
