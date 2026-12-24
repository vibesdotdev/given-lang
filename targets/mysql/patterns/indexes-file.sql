«each x in logic.turns.sought»
CREATE INDEX `given_by_«q x.field»` ON «show x.set as set» (`«q x.field»`«if x.kind is "text"»(100)«end»);
«end»
