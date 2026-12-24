// Who may see what. This only counts where nobody can look at everything: in a browser alone it protects nothing, as all of it is there.

«brought»
«each x in logic.sees»

// «x.said»
«bring "onlyShow" from "seen"»(«show x.set as list», «if x.never»() => false«else»«show x.which as test»«end»«if x.field», «quoted camel x.field»«end»)
«end»
«each k in logic.known»

// «k.said»
«if not k.kind is "noticed"»
«show k as known»
«end»
«end»
«if logic.sets»

«else if logic.numbers»

«end»
«each s in logic.sets»
«bring "called" from "seen"»(«quoted s.name», «bring camel s.name from "sets/" file s.name»)
«end»
«each n in logic.numbers»
«bring "called" from "seen"»(«quoted n.name», «show n as number»)
«end»
