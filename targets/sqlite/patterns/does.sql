«if logic.reacts»
INSERT INTO given_change (one) VALUES (1);
«end»
«if clock»
«show starts-by-itself»
«end»
«each e in does»
«show e as effect»
«end»
«if clock»
«show ends-by-itself»
«end»
«if logic.reacts»
DELETE FROM given_change;
«end»
