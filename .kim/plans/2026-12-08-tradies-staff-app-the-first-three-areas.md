# Tradies staff app: the first three areas

From your notes, the best place to start:
- The real estate management
- Stock management (across the vans and the warehouse)
- Scheduling clients / re-scheduling clients

## Decided (owner, interview of 2026-12-08)
- **Stock** is across the vans and the warehouse. The people handling it will mostly do so in a **mobile app for the tradie product** (your thinking, 2026-12-08), so stock at the van and in the warehouse is designed for the phone first, in its own folder (`design/apps/trade/mobile/`); the office keeps a desktop view of what is where.
- **Real estate management** (agreed 2026-12-08) is the office handling rental repairs ordered by an agency's property manager, with three parties on each job:
  1. Take the work order: the agency's number, the property, what's wrong, the tenant's name and phone, and a spending limit.
  2. Get in the door: contact the tenant, agree a time, and keep the agency informed if the tenant doesn't answer.
  3. Stay inside the limit: if the fix will cost more, stop and get the property manager's OK.
  4. Close it off the way the agency wants: photos and notes to the property manager, and an invoice quoting the agency's number, made out to the landlord care of the agency.
  5. Keep the relationship: every job per agency and per property, so repeat faults and slow-paying agencies show.
- **In the first version, all seven pieces** (your answer): the work-order list, one work order, properties, agencies and their property managers, arranging access with the tenant, the job report to the agency, and invoicing the agency on the landlord's behalf.
- **Its screens:** the list of work orders by where each is stuck (new, waiting on the tenant, waiting on approval, booked, done but not reported or invoiced), one work order with its three parties, and a property's history.

- **Stock, all seven jobs in the first version** (your answer): see what is where, move warehouse to van, move van to van, a part used on a job comes off that van, receive a delivery, a stock take of one place with its differences, and a warning when a van or the warehouse runs low.

- **Scheduling clients:** the client is the tenant (for a work order) or the householder or business that called, handled the same way (your answer).
- **How a client is scheduled** (my guess at usual industry practice, which you asked for; to check with the first customer):
  1. The work becomes a job with an address and a contact.
  2. The office looks at a board, a row per technician, for a gap near other jobs with someone licensed.
  3. The office proposes a window, not an exact time, by call or text. A tenant who doesn't answer after two or three tries is passed back to the property manager.
  4. The client agrees, the visit is booked, and the client gets a confirmation text (newer tools: a link to pick from offered windows).
  5. A reminder the day before, and "on my way" when the technician leaves the job before.
  6. The technician sees it in their day on the phone.
- **Rescheduling** (same guess): the client can't make it, a job overran, or someone is sick. The office moves the visit on the board, the client is texted the new time, the technician's day updates, and the property manager is told if a rental job slips past what was promised.

## Open, to ask the first customer
- How work orders reach the tradie today (email from the agency's system, a call, a portal). Until known, the designs let the office type a work order in by hand, and leave room for one that arrives by email.

- Who handles stock day to day, and what goes wrong with it today.

- Which of the three areas matters most to the first customer (skipped).

## What is drawn, one FigCraft file per line (agreed)
Each main screen comes as two or three options for you to pick from.

**Office, in the staff app** (`design/apps/trade/staff/`, desktop and phone widths)
1. `work-orders`: the list of work orders by where each is stuck (new, waiting on the tenant, waiting on approval, booked, done but not reported or invoiced).
2. `work-order`: one work order with its three parties, the spending limit and asking the property manager to go over it, its visits, its report and its invoice. A work order can be typed in by hand.
3. `properties`: the properties, and one property with its tenant, landlord, agency and past jobs.
4. `agencies`: the agencies, and one agency with its property managers, its open work orders and what it owes.
5. `arrange-access`: visits to book, each with how far contact with the client has got (not contacted, texted, no answer twice, agreed), and passing a silent tenant back to the property manager.
6. `job-report`: the photos and notes sent to the property manager when the work is done.
7. `agency-invoice`: the invoice from a finished work order, to the landlord care of the agency, quoting the agency's number.
8. `schedule`: what the office looks at to choose a time, as three options: a week by person, a day by van, and a list of visits to book with free times suggested.
9. `book-visit`: booking one visit: the window offered, the crew, the refusal when someone is double-booked or not licensed, and the confirmation text.
10. `move-visit`: moving a visit, and who is told.
11. `stock`: what is where, each part across the warehouse and every van, with the warning when a place runs low.

**Crew and storeperson, in a tradie mobile app** (`design/apps/trade/mobile/`, phone width)
12. `van-stock`: my van's stock, and what is running low.
13. `use-part`: a part used on a job comes off that van.
14. `transfer`: moving stock from the warehouse to a van, and from van to van.
15. `receive-delivery`: receiving a delivery into the warehouse.
16. `stock-take`: counting one place and recording the differences.

Route planning and the crew's day on the phone come after these.
