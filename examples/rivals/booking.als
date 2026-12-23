-- samples/booking.given in Alloy 6. "after ok" in the last fact is the "Refuse anything that leaves" sentence.
module booking
open util/ordering[Day]
sig Day {}
var sig Room {}
var sig Booking { var room: one Room, var start: one Day, var end: one Day }

pred clash[a, b: Booking] { a != b and a.room = b.room and lt[a.start, b.end] and gt[a.end, b.start] }
pred ok { no a, b: Booking | clash[a, b] }
fact start { no Room and no Booking }

pred same[b: Booking] { b.room' = b.room and b.start' = b.start and b.end' = b.end }
pred addRoom { some r: Room' - Room | Room' = Room + r and Booking' = Booking and all b: Booking | same[b] }
pred removeRoom { some r: Room { Room' = Room - r
  Booking' = Booking - room.r and all b: Booking' | same[b] } }
pred addBooking { some b: Booking' - Booking { Room' = Room and Booking' = Booking + b
  gt[b.end', b.start'] and all x: Booking | same[x] } }
pred removeBooking { some b: Booking | Room' = Room and Booking' = Booking - b and all x: Booking' | same[x] }
pred moveBooking { Room' = Room and Booking' = Booking
  some b: Booking { b.room' = b.room and all x: Booking - b | same[x] } }
pred stay { Room' = Room and Booking' = Booking and all b: Booking | same[b] }

fact moves { always (stay or ((addRoom or removeRoom or addBooking or removeBooking or moveBooking) and after ok)) }
assert neverClash { always ok }
check neverClash for 2 but 4 Day, 6 steps
check neverClash for 3 but 6 Day, 8 steps
