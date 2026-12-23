# Design: proof, for any number of things

**The criticism.** "You say the sentences are formally verified. You try up to 2 of each thing and call it a day."
That was true when this was written. This design makes a promise mean *always*, and keeps today's search for what it is best at: stories.

**Agreed, and built.** [DESIGN.md](../../DESIGN.md#what-is-proved) says what there is now. This is how it came to be, with the trial it rests on.

## What a check would say

```
always  There are never more than 1 loan per book.                    proved for any number of things
breaks  There are never sessions whose user is not in active users.   1. user 1 is added … (as now)
so far  There are never more than 1 payments per order.               holds up to 2 of each; not proved, because of statement 9
never   Nobody can ever remove a user: statement 5 always refuses it.
```

The last kind is new, and came out of the prototype by itself: sentences that together forbid something altogether.

## How

1. The published form (`given core`) is turned into logic. Ids are any whole numbers, and a set is whatever fits its sentence,
   so nothing in it has a size.
2. For each promise, two questions go to a solver. Is it so at the start? And if every promise is so before a change, can it
   not be so after that change and everything it sets off? Two times no, and it is so forever. This is induction.
3. The rounds of "whenever" are followed until the solver says nothing more is due, for any number of things at once.
4. What a guard asks when something is added is tried as a promise too, and kept only if it can be proved.
   That is what a person would have to think of in most provers.
5. When there is no proof, today's search still looks for a story, and says "so far" if there is none.

A solver that says "I don't know" is never taken as a yes.

## Evidence

[prove.py](prove.py) does all of this in about 350 lines, over z3.

| | |
|---|---|
| Promises, refusals and links in the 19 samples and examples that have any | 39 of 40 proved, for any number of things |
| Longest | 1.2 s (`payment.given`); most take 0.1 to 0.4 s |
| Not proved | "never more than 1 payments per order", which needs a fact about charges nobody has stated |

A translation that is wrong could prove anything, so it was attacked. [tests/prove.test.ts](https://github.com/vibesdotdev/given-lang/blob/main/tests/prove.test.ts) grew out of that. The attack took each sentence out of each of the
smaller samples in turn, added 240 programs made at random, and asked the checker about all 420 programs. Of 683 answers:

| Checker | Prover | |
|---|---|---|
| story that breaks it | **proved** | **0** — this would be a mistake in the prover |
| holds up to 2 | proved | 428 |
| holds up to 2 | not proved | 115, nearly all random rules that do two things for many at once |
| breaks or gave up | not proved | 140 |

4 programs took over 20 seconds. In 8 programs it said that something can never happen; the checker, trying up to 60,000 changes, never saw it happen.
The attack found a mistake in the prototype itself, which is what it is for.

**It also found a mistake in Given.** The prover would not prove "never more than 1 loan per book": someone can *move* a loan to another
book. The checker never tried that, said it holds, and the generated Postgres let it happen. That is being fixed by itself, first,
because a proof is only worth what it assumes. The numbers above assume it is fixed.

## What it can't prove

- **Totals and open-ended counts**, such as "the total of all lines is the order's total". "At most 3 per …" is fine. A count that
  is compared with another amount may be any number to the solver, so it can prove less, never more.
- **Multiplying two fields.** Solvers may not answer.
- **What generated code does.** That is still tried and not proved. What is proved is the sentences.
- **Whether the sentences say what you meant.** Nothing can.

## Trust

- The questions are written as SMT-LIB text, the format solvers share, so z3 is a choice and not a part of Given. A second one,
  cvc5, can be asked the same.
- The lock file keeps what was proved, by which solver, and against which sentences. `given check` without a solver still accepts it
  if the sentences haven't changed, and otherwise says "so far".
- `attack` becomes a test: every program made at random is asked of both.

## Lanes

1. **Logic**: published form to SMT-LIB, in Blood and TypeScript, the same text. Asking a solver, the four answers, the lock file.
2. **Attack**: as a test, with far more programs, and with two solvers.
3. **Doing two things for many at once**, which is most of what isn't proved.
4. **Totals**: a total moves by what changed, so the solver can be told how, without adding anything up.

## Questions, all answered as recommended

1. **Is a solver beside `given` acceptable?** z3 is one MIT-licensed program of about 30 MB. Recommended: use one if it is there, and have
   the installer offer it. The other way is a prover of our own in Blood: nothing to install, much less proved, and one more thing to distrust.
2. **May `given build` go on when a promise is only "so far"?** Recommended: yes, and it says so each time, with a way to insist (`--proved`).
3. **Should "never" about something nobody can ever do be an error?** Recommended: a warning, as with rights that leak.
