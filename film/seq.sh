S=/tmp/claude-0/s/720462579639/scratchpad; cd $S/v; export PATH=$S/rel/n:$PATH
r(){ n=$1; shift; script -q -c "cd t1 && stty cols 100 rows 40 && $*" --log-out $n.out --log-timing $n.time > /dev/null; }
r fix1 given build --yes; grep -o '"new":true' t1/checks/pieces/*.json | wc -l; r take1 given take out/src/server/db.ts; r check2 given check --yes; grep -a 'checks are right\|Done\.' fix1.out check2.out
