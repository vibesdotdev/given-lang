«know of which.from»«know before ""»
«each l in looks»
«if l.name is t.list.name»
DELETE FROM "given_«snake r.name»" WHERE «if alone»id = «row».id AND «end»id NOT IN (SELECT id FROM («show this as offenders»));
INSERT INTO "given_«snake r.name»" (id«show copies») SELECT id«show copies» FROM («show this as offenders») WHERE «if alone»id = «row».id AND «end»id NOT IN (SELECT id FROM "given_«snake r.name»");
«each x in logic.things»
«if x.name is of.thing»
«if x.fields»
UPDATE "given_«snake r.name»" SET «each f in x.fields»"«q f.name»" = x."«q f.name»"«between», «end» FROM («show this as offenders») AS x WHERE «if alone»"given_«snake r.name»".id = «row».id AND «end»x.id = "given_«snake r.name»".id;
«end»
«end»
«end»
«end»
«end»
