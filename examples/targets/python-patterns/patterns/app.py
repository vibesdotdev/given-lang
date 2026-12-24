"""Made from sentences, so change those instead."""
from given import App
«brought»

NAMES = {«each o in logic.names»«quoted o.name»: «o.id»«between», «end»}

«each r in logic.rules»
«if r.what.kind is "only"»

def «snake r.name»(now, «safe snake r.what.which.one»):
    """«r.said»"""
    return «show r.what.which.so as expr»
«else if r.what.kind is "when"»

def «snake r.name»(now, «safe snake r.what.one»):
    """«r.said»"""
    «if r.what.so»
    if not («show r.what.so as expr»): return
    «end»
    «each e in r.what.does»
    «show e as effect»
    «end»
«else if r.what.kind is "every"»

def «snake r.name»(now):
    """«r.said»"""
    «each e in r.what.does»
    «show e as effect»
    «end»
«else if not r.what.kind is "settled"»

def «snake r.name»(now):
    """«r.said»"""
    «show r.what as wrong»
«end»
«end»
«each b in logic.buttons»

def press_«snake b.button.name»(now«if b.set», «safe snake b.one»«end»):
    """«b.said»"""
    «each e in b.does»
    «show e as effect»
    «end»
«end»


class Program(App):
    ME = «if logic.me»«quoted logic.me.set.name»«else»None«end»
    BLANK = {
        «each t in logic.things»
        «quoted t.list.name»: «show t.blank as values»,
        «end»
    }
    ONE = {
        «each t in logic.things»
        «if t.single»
        «quoted t.list.name»: {«if t.start»«each x in t.start»«show x as value»«between», «end»«end»},
        «end»
        «end»
    }
    SETS = {
        «each s in logic.sets»
        # «s.said»
        «quoted s.name»: («quoted s.of.from.name», lambda now, all: «if s.of.which.so»[«safe snake s.of.which.one» for «safe snake s.of.which.one» in all if «show s.of.which.so as expr»]«else»all«end»),
        «end»
    }
    NUMBERS = {
        «each n in logic.numbers»
        # «n.said»
        «quoted n.name»: lambda now: «if n.sum»sum(«show n.sum as expr» for «safe snake n.one» in «show n.which as some»)«else»len(«show n.which as some»)«end»,
        «end»
    }
    GUARDS = [
        «each r in logic.rules»
        «if r.what.kind is "only"»
        («quoted r.what.act», «quoted r.what.set.name», «if r.what.field»«quoted r.what.field»«else»None«end», «snake r.name», «quoted r.n», «quoted r.told»),
        «else if r.what.kind is "settled"»
        («quoted r.what.act», «quoted r.what.set.name», «quoted r.what.field», lambda now, row: False, «quoted r.n», «quoted r.told»),
        «end»
        «end»
    ]
    WRONG = [
        «each r in logic.rules»
        «if r.what.kind is "never"»
        («snake r.name», «quoted r.n», «quoted r.told»),
        «else if r.what.kind is "at-most"»
        («snake r.name», «quoted r.n», «quoted r.told»),
        «end»
        «end»
        «each l in logic.links»
        (lambda now: [x for x in «show l.set as list» if not now.has(«quoted l.to.name», x[«quoted l.field»])], «quoted l.n», «quoted l.told»),
        «end»
    ]
    RULES = [
        «each r in logic.rules»
        «if r.what.kind is "when"»
        {"on": "«if r.what.added»added«else»removed«end»", "which": lambda now: «show r.what.which as some», "do": «snake r.name»},
        «end»
        «end»
    ]
    EVERY = [«each r in logic.rules»«if r.what.kind is "every"»(«r.what.seconds», «snake r.name»), «end»«end»]
    BUTTONS = [«each b in logic.buttons»(«quoted b.button.label», «if b.set»«quoted b.set.name»«else»None«end», press_«snake b.button.name»)«between», «end»]


if __name__ == "__main__":
    «each t in logic.texts»
    print(«quoted t»)
    «end»
    pass
