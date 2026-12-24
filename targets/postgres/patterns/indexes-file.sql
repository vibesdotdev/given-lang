«each x in logic.turns.sought»
CREATE INDEX ON «show x.set as set»«if x.kind is "text"» USING hash«end» ("«q x.field»");
«end»
