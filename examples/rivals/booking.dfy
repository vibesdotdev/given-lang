// samples/booking.given in Dafny, for any number of rooms, bookings and days.
datatype Booking = Booking(room: nat, start: int, end: int)
datatype World = World(rooms: set<nat>, bookings: map<nat, Booking>)

predicate Clash(a: Booking, b: Booking) { a.room == b.room && a.start < b.end && a.end > b.start }
predicate Apart(w: World) { forall i, j :: i in w.bookings && j in w.bookings && i != j ==> !Clash(w.bookings[i], w.bookings[j]) }
predicate RoomsExist(w: World) { forall i :: i in w.bookings ==> w.bookings[i].room in w.rooms }
ghost predicate Good(w: World) { Apart(w) && RoomsExist(w) }

datatype Change = AddRoom(r: nat) | RemoveRoom(r: nat) | AddBooking(i: nat, b: Booking) | RemoveBooking(i: nat) | MoveBooking(i: nat, start: int, end: int)

function Do(w: World, c: Change): World {
  match c
  case AddRoom(r) => w.(rooms := w.rooms + {r})
  case RemoveRoom(r) => World(w.rooms - {r}, map i | i in w.bookings && w.bookings[i].room != r :: w.bookings[i])
  case AddBooking(i, b) => if i !in w.bookings && b.room in w.rooms && b.end > b.start then w.(bookings := w.bookings[i := b]) else w
  case RemoveBooking(i) => w.(bookings := w.bookings - {i})
  case MoveBooking(i, s, e) => if i in w.bookings then w.(bookings := w.bookings[i := w.bookings[i].(start := s, end := e)]) else w
}
// "Refuse anything that leaves two bookings of the same room that overlap."
ghost function Step(w: World, c: Change): World { var next := Do(w, c); if Apart(next) then next else w }

lemma FromNothing() ensures Good(World({}, map[])) {}
lemma Always(w: World, c: Change) requires Good(w) ensures Good(Step(w, c)) {}
