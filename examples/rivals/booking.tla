---- MODULE booking ----
\* samples/booking.given in TLA+. "Ok'" in Next is the "Refuse anything that leaves" sentence.
EXTENDS Naturals
CONSTANTS RoomIds, BookingIds, Days, None
VARIABLES rooms, bookings  \* bookings[b] is None, or [room, start, end]
vars == <<rooms, bookings>>
Held == {b \in BookingIds : bookings[b] # None}
Clash(a, b) == bookings[a].room = bookings[b].room /\ bookings[a].start < bookings[b].end /\ bookings[a].end > bookings[b].start
Ok == \A a, b \in Held : a # b => ~Clash(a, b)
RoomsExist == \A b \in Held : bookings[b].room \in rooms
Init == rooms = {} /\ bookings = [b \in BookingIds |-> None]
AddRoom(r) == r \notin rooms /\ rooms' = rooms \cup {r} /\ UNCHANGED bookings
RemoveRoom(r) == r \in rooms /\ rooms' = rooms \ {r}
  /\ bookings' = [b \in BookingIds |-> IF b \in Held /\ bookings[b].room = r THEN None ELSE bookings[b]]
AddBooking(b, r, s, e) == b \notin Held /\ r \in rooms /\ e > s
  /\ bookings' = [bookings EXCEPT ![b] = [room |-> r, start |-> s, end |-> e]] /\ UNCHANGED rooms
RemoveBooking(b) == b \in Held /\ bookings' = [bookings EXCEPT ![b] = None] /\ UNCHANGED rooms
MoveBooking(b, s, e) == b \in Held /\ UNCHANGED rooms
  /\ bookings' = [bookings EXCEPT ![b].start = s, ![b].end = e]
Change == \/ \E r \in RoomIds : AddRoom(r) \/ RemoveRoom(r)
          \/ \E b \in BookingIds : RemoveBooking(b) \/ \E s, e \in Days : MoveBooking(b, s, e) \/ \E r \in RoomIds : AddBooking(b, r, s, e)
Next == Change /\ Ok'
Spec == Init /\ [][Next]_vars
====
