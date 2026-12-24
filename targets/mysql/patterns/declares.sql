DECLARE it_id INTEGER;
«each t in logic.things»
«if t.name is thing»
«each f in t.fields»
DECLARE `it_«q f.name»` «show f as spelled»;
«end»
«end»
«end»
