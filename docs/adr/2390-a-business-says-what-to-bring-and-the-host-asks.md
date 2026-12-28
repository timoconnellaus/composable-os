# ADR 2390: A business says what to bring, and the host asks

Status: accepted, 2026-12-25 (stage 179). Builds on
[ADR 0401](0401-behaviours-instead-of-write-hooks.md) (rules are behaviours the host holds),
[0501](0501-a-record-s-states-claim-its-place.md) and
[0560](0560-a-paid-line-moves-a-record-that-exists.md) (a place held while it is paid for).

## Context

A reformer class needs grip socks. Some people own a pair, some borrow one, some buy one. A gym that
only writes "bring socks" on the page has a queue at the desk five minutes before the class, and one
that adds socks to every booking charges people who have some. The question has to be asked when
somebody books, and the answer has a price, so it cannot be a screen's job.

## Decision

1. **Three declarations.** An object is a thing people need (`gear`), or it says what to bring to it
   (`bring`: a relation to gear and a "Good to know" field), or it keeps what somebody said
   (`bringOf`: whose it is, the paths to what it is for, and the fields the answers go in). Bookings
   declares them on its gear, on class types, one to ones and rooms, and on bookings,
   appointments and rooms booked for themselves. Another pack may declare them on its own objects.
2. **The host asks.** `bring.options` answers, for one person, what is needed, each way to have it
   (their own, borrow, buy, or go without what is only nice to have), what each costs them, and what
   they said last time. It is for a pack's tool, never a direct call. A record the caller may not
   read is not found, and a customer asks for themselves or a child linked to them.
3. **"I have some" is always offered**, and always enough. A default ("everyone starts on Borrow")
   only picks for them; anybody can change it.
4. **The host prices.** Whatever a caller sends, only the thing and the way are read. Borrowing costs
   what the gear says, buying costs what the shop charges now, and either costs nothing to somebody
   whose plan makes it free at the time of the class. The name and the price are written on the
   booking, so what was agreed stays when the price changes.
5. **A customer's booking with a must-have unsaid is refused** (rule `gear`), wherever it comes from:
   the website, the app, the API or an assistant. Staff are not refused. At the desk it is kept as
   not said, the class list says who is still to ask, and the reminder asks.
6. **Money.** A drop-in's gear is on the same order line as its place, paid once. With a plan or a
   pass, or a one to one paid at the desk, it is owed at the desk, and `gearPaid` records that the
   desk took it. Paid gear is not changed by its customer. After the class starts nobody but staff
   changes it. An account a pack role alone lets in (a coach) is told who needs what and nothing of
   what is owed or paid: `bring.options` answers null for both. The desk's grant tells them.
7. **A move takes the answers with it**, at the price agreed. A place taken from the waitlist is
   asked for again. A class changed to a dearer one is judged by what was paid for the class alone,
   without the gear on the same order (ADR 2262).
8. **Joined online needs nothing.** `bringOf.unless` names a true or false field of the record; while
   it is true nothing is asked, whatever was sent.
9. **The relations to the shop and to plans come with parts** (stage 78), so Bookings still requires
   no other pack. With no shop there is nothing to buy; with no plans nothing is free with one.
10. **A class booked every week asks once.** The answer is kept on the weekly booking
    (`repeats.gear`, ADR 2260) and given for each week the host books, priced that week. What they
    buy is bought with the first and theirs from then on; what they borrow is owed each time. A
    must-have unsaid refuses the setting of it, never a week: when a thing is lent no more, that
    week is booked, the answer is kept as not said, and the reminder asks. Changing one week's
    answer changes that week.
11. **What somebody needs first comes before the gear** (ADR 2171), in the host's order and on the
    page: nothing is chosen or paid for by somebody who cannot book yet.

## Consequences

A gym with no gear set up sees no change: nothing is asked and nothing is written.

A promo code on a drop-in takes its share off the socks too, because they are one line. Borrowed
things are not counted: two people can borrow the last pair (piece 45). What the desk takes for gear
is recorded on the booking and not put through the till. Event tickets have "Good to know" lines and
no gear (piece 43).

## Considered

- The phone's part that asks (`bookings-native-parts`) is not marked `noPurchase` any more: that mark
  also forbids showing a price, and "Borrow $3.00" is one. As with a one to one (ADR 2122), nothing in
  the app takes a payment or links to one: the gear is a thing used at the gym, and owed at its desk.
- **Selling socks as a shop order beside the booking.** Two payments, two refunds, and nothing on
  the class list for the coach.
- **Refusing staff as well.** The person on the phone may not know, and the desk can ask on the day.
- **A checkbox "I have read what to bring".** It tells the desk nothing.

## Note, 2026-12-26 (stage 185)

Gear may name what is lent. Then borrowing keeps one for the class, and buying takes one off the shelf,
with the booking ([ADR 2454](2454-lent-and-bought-with-a-booking.md)). Gear that names nothing is as here.
