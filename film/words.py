"""The words of the film: when, where and how."""
FIRST=['When the title is empty,','say "Write what you want to do."']; T0=0.7; PACE=0.047
def typed():
    n=0; out=[]
    for k,l in enumerate(FIRST):
        for c in l:
            out.append(T0+n*PACE+k*0.35); n+=1
    return out
# text, from, to, height on the page (0..1), size at 1080, font, colour
INK=(238,245,242); TEAL=(130,220,209); QUIET=(160,184,178)
LINES=[
 ("That's one check.",7.6,9.9,.13,78,'serif',INK),
 ('An AI builds the app.',10.5,13.6,.13,66,'serif',INK),
 ('Another one checks it. 229 times.',15.0,18.5,.085,66,'serif',INK),
 ('6 are wrong.',20.6,22.3,.085,72,'serif',INK),
 ('Go fix it.',25.0,27.2,.885,78,'serif',INK),
 ('Now it works.',32.4,34.4,.885,78,'serif',INK),
 ('Given',37.3,99,.705,150,'serif',INK),
 ('Say what you want. Get an app that does it.',38.3,99,.838,50,'serif',INK),
 ('given.vibes.dev',39.2,99,.915,34,'mono',TEAL),
]
LEFT={'An AI builds the app.':.06}
