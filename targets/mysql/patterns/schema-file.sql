-- Everything at once: mysql app < schema.sql

«show own-file»
«if logic.counts-days»

«show days-file»
«end»
«each t in logic.tables»

«show t as table-file»
«end»
«if logic.loose-links»

«show refs-file»
«end»
«if logic.me»

«show refs-file»
«end»
«each s in logic.sets»

«show s as set-file»
«end»
«each n in logic.numbers»

«show n as number-file»
«end»
«each t in logic.things»
«if t.guarded»

«show t as single-file»
«end»
«end»
«if logic.turns.whole.firsts»

«show waits-file»
«end»
«each r in logic.held»

«show r as rule-file»
«end»
«if logic.turns.sought»

«show indexes-file»
«end»
«if logic.acts»

«show settle-file»
«end»
«each b in logic.buttons»

«show b as button-file»
«end»
«each r in logic.timed»

«show r as every-file»
«end»
«each t in logic.things»
«if t.today»

«show t as today-file»
«end»
«end»
«each q in logic.questions»

«show q as answer-file»
«end»
«each r in logic.timed»

«show r as clock-file»
«end»
«each t in logic.things»
«if t.today»

«show midnight-file»
«end»
«end»
