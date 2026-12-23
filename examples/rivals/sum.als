-- examples/rivals/sum.given in Alloy: numbers up to 31, not only the few that look interesting.
sig Item { width, height: Int } { width >= 0 height >= 0 }
assert small { all i: Item | plus[i.width, i.height] <= 9 }
check small for 1 but 6 Int
