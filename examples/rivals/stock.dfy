// samples/stock.given in Dafny, for any number of everything. Signing in is a parameter (me), 0 for nobody.
datatype Customer = Customer(limit: int)
datatype Product = Product(price: int, stock: int)
datatype Order = Order(customer: nat, product: nat, quantity: int, total: int)
datatype World = World(customers: map<nat, Customer>, products: map<nat, Product>, orders: map<nat, Order>)

predicate Linked(w: World) { forall i :: i in w.orders ==> w.orders[i].customer in w.customers && w.orders[i].product in w.products }
predicate InStock(w: World) { forall i :: i in w.products ==> w.products[i].stock >= 0 }
predicate Dear(w: World, o: Order) {
  o.product in w.products && o.customer in w.customers &&
  o.quantity * 2 > w.products[o.product].price + w.customers[o.customer].limit + 3
}
predicate Affordable(w: World) { forall i :: i in w.orders ==> !Dear(w, w.orders[i]) }
predicate Good(w: World) { Linked(w) && InStock(w) && Affordable(w) }

datatype Change =
  | AddCustomer(i: nat, c: Customer) | RemoveCustomer(i: nat) | SetLimit(i: nat, limit: int)
  | AddProduct(i: nat, p: Product) | RemoveProduct(i: nat) | SetPrice(i: nat, price: int) | SetStock(i: nat, stock: int)
  | AddOrder(i: nat, o: Order) | RemoveOrder(i: nat) | SetQuantity(i: nat, quantity: int) | SetTotal(i: nat, total: int)

function Do(w: World, me: nat, c: Change): World {
  match c
  case AddCustomer(i, x) => if i in w.customers then w else w.(customers := w.customers[i := x])
  case RemoveCustomer(i) => w.(customers := w.customers - {i}, orders := map k | k in w.orders && w.orders[k].customer != i :: w.orders[k])
  case SetLimit(i, n) =>
    if i in w.customers && me in w.customers && w.customers[me].limit > w.customers[i].limit
    then w.(customers := w.customers[i := Customer(n)]) else w
  case AddProduct(i, x) => if i in w.products then w else w.(products := w.products[i := x])
  case RemoveProduct(i) => w.(products := w.products - {i}, orders := map k | k in w.orders && w.orders[k].product != i :: w.orders[k])
  case SetPrice(i, n) => if i in w.products then w.(products := w.products[i := w.products[i].(price := n)]) else w
  case SetStock(i, n) => if i in w.products then w.(products := w.products[i := w.products[i].(stock := n)]) else w
  case AddOrder(i, o) =>
    if i !in w.orders && o.customer == me && me in w.customers && o.product in w.products
       && 1 <= o.quantity <= w.products[o.product].stock && w.products[o.product].stock != 0
    then var p := w.products[o.product];
         w.(orders := w.orders[i := o.(total := o.quantity * p.price)], products := w.products[o.product := p.(stock := p.stock - o.quantity)])
    else w
  case RemoveOrder(i) => w.(orders := w.orders - {i})
  case SetQuantity(i, n) => if i in w.orders && w.orders[i].quantity >= 1 then w.(orders := w.orders[i := w.orders[i].(quantity := n)]) else w
  case SetTotal(i, n) => if i in w.orders && w.orders[i].quantity >= 1 then w.(orders := w.orders[i := w.orders[i].(total := n)]) else w
}
// The two "Refuse anything that leaves" sentences.
function Step(w: World, me: nat, c: Change): World { var next := Do(w, me, c); if InStock(next) && Affordable(next) then next else w }

lemma FromNothing() ensures Good(World(map[], map[], map[])) {}
lemma Always(w: World, me: nat, c: Change) requires Good(w) ensures Good(Step(w, me, c)) {}
// What the refusal is not needed for: an order never takes stock below nothing by itself.
lemma OrdersFit(w: World, me: nat, i: nat, o: Order) requires InStock(w) ensures InStock(Do(w, me, AddOrder(i, o))) {}
