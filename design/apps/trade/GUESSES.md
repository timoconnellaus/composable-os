# Tradies designs: what we guessed, as questions for the first customer

The designs in this folder rest on these guesses. Each is written as a question to ask the first
customer, who runs Simpro today. An answer that differs changes the screens named beside it. The
cast and the model are in [`README.md`](README.md); the options are in [`OPTIONS.md`](OPTIONS.md).

## Work orders and agencies

1. How do work orders reach you today: an email from the agency's system, a phone call, a portal? The designs let the office type one in and show one that came by email. (`work-orders`)
2. Do you call a work order nobody has acted on "new", or would "Order received" read right as the first group and the first step? (`work-orders`, `work-order`)
3. When a tenant has agreed a time and the visit is not booked yet, where should the work order sit? The list keeps it under "Waiting on the tenant". (`work-orders`)
4. Is the spending limit wanted on every row of the list, or only once a quote goes over it? (`work-orders`)
5. Do you keep a record of what a job was worked on (the toilet cistern, the hot water unit), so a repeat fault at a property can be marked? (`properties`)
6. Does each agency have its own payment terms and a separate accounts email, and is "usual time to pay" a number you would use? (`agencies`, `agency-invoice`)
7. Does every agency want the job report before the invoice, with a photo before and a photo after? (`job-report`, `agency-invoice`)
8. Should an invoice over the spending limit be refused until the agency approves the extra? (`agency-invoice`)
9. Do you chase money invoice by invoice, by a statement for the agency, or both? The designs send two reminders, then a statement. (`agencies`, `agency-invoice`)
10. Do householders' invoices belong in the same "Invoices to send" list as agencies' invoices? (`agency-invoice`)
11. Is "Recommendations" the heading you use on a job report? (`job-report`)
12. Are properties best kept with jobs and agencies with people, and is "Customer jobs" your name for work that does not come from an agency? (the menu)

## Arranging access and scheduling

13. Do you offer a client a window and not an exact time, by text first? Is two tries the point where a silent tenant goes back to the property manager? (`arrange-access`)
14. Is it right that a text to a client never names the technician, because the crew is chosen when the visit is booked? (`arrange-access`, `book-visit`)
15. When a second work order comes in for an address that already has a visit booked, do you add it to that visit? Is 45 minutes more a fair default? (`book-visit`)
16. Is the property manager emailed when a rental visit is booked, and again when it moves? (`book-visit`, `move-visit`)
17. When you move a visit, is the client told the new time or asked whether it suits? (`move-visit`)
18. When a visit goes to another crew inside the same window, is it right that the client is not told? (`move-visit`)
19. Is holding a text for 5 seconds the right way to allow an undo? (`book-visit`, `move-visit`)
20. Should the technician be listed under "Who is told" when a visit is booked, as they are when one moves? (`book-visit`)
21. Would you read a time worked out from where the van is now as "About 12:55 pm", or do you say "ETA"? (`schedule`)
22. Do you plan tomorrow's runs in the afternoon, from the day view, and is "runs" your word? (`plan-the-day`)
23. What should the planner balance: driving time, each visit's window, licences, where each van starts? The numbers drawn come from a made-up model. (`plan-the-day`)
24. Does anyone take a van home, as Priya does, and does an apprentice have set days away, as Liam does at TAFE? (`schedule`, `plan-the-day`)
25. Should free times offered to a client name the crew that would be free? (`schedule`)

## Stock in the office

26. Do you keep a minimum for each part in each place, and is "minimum" your word for it? (`stock`, phone `van-stock`)
27. Do you say stock is "in" the van or "on" the van? The designs say "in Van 1". (every stock screen)
28. Is restocking a van "what it used since its last load, topped up to its minimum"? Are "load list" and "Vans to restock" your words? (`transfers`)
29. Is a transfer asked for, then sent, then received, with the stock leaving the giver when sent and joining the receiver when received? (`transfers`, phone `transfer`)
30. "Send Van 2's load list to Pat" makes a transfer that is asked for, not sent. Would "Ask Pat for Van 2's load list" be clearer? (`transfers`)
31. Does the office ever mark a transfer sent or received for someone else? (`transfers`)
32. Would the office ask one van for a part for another van, or only the warehouse? (`transfers`)
33. Does a booked visit list the parts it needs, so a van that lacks one shows up the day before? (`stock`)
34. Does a stocktake set the stock at once, with the office checking each difference afterwards (write off, add to a job, count again)? (`stock-takes`, phone `stock-take`)
35. Do parts carry a cost, and is a missing part added to a job billed at cost? (`stock-takes`)
36. Is a text the way to remind whoever is counting? (`stock-takes`)
37. Who handles stock day to day, and what goes wrong with it today? (all of stock)

## The phone app

38. Do the crew want three tabs (My day, Van stock, Transfers) and the storeperson four (Stock, Transfers, Deliveries, Stocktake)? Is the storeperson one person, as Pat is? (the phone app's frame)
39. When a part is below minimum and nothing has been asked for, should Van stock offer "Ask the Warehouse for parts"? (`van-stock`)
40. May a technician receive a one-line transfer straight from the part, or only from the transfer? (`van-stock`, `transfer`)
41. Using more of a part than the van shows is allowed and marks the part to be counted. Is that right, or should it be refused? (`use-part`)
42. Sending more than a place has is refused. Is that right? (`transfer`)
43. May the sender cancel a sent transfer until it is received? (`transfer`)
44. Does the storeperson change the amounts on a load list when sending, or only tick them? (`transfer`)
45. Is a delivery "due" an order the office typed in, and do damaged items stay out of stock while the office is told what is short and damaged? (`receive-delivery`)
46. Are Reece and Tradelink the right kind of supplier to show? (`receive-delivery`)
47. Can a stocktake stay open over days while the van keeps working, as Van 1's does? (`stock-take`)
48. When a part is used after it was counted, should its count come down by itself, or should it be counted again? (`stock-take`)
49. Should the count be made without seeing the recorded number? (`stock-take`)
50. With no signal, parts used are kept on the phone and sent later. Is that enough, or must receiving and stocktakes work without signal too? (`use-part`, `receive-delivery`)
51. Do you say "items" for the total count ("3 parts, 7 items")? (`transfer`, `transfers`)
52. My day is drawn on the Scheduling page of `design/apps/trade.figcraft`; its guesses are that work's to list here.
53. On the phone the storeperson's Stock tab shows what the Warehouse holds, the parts below minimum first, and a part opens to what each place holds. Is looking enough there, or does Pat order from the supplier on the phone too? (phone `stock`)
54. Which rules does the office change itself? Jobs settings holds the fallback spending limit, when a tenant counts as not answering, when an approval is late, the visit window, the texts to tenants, payment terms, reminders and the three prices. Stock settings holds load lists, how often each place is counted, and how a part is priced on an invoice. (`jobs-settings`, `stock-settings`)
55. Is a part with no price of its own charged at cost plus a set percentage? The design says 40%. (`stock-settings`)
56. What should the Jobs slice's Home show first? It shows new work orders, approvals not answered, tenants not answering, job reports and invoices to send, and overdue invoices. (`jobs-home`)
57. Does a paid invoice need anything done to it, such as a receipt sent again? The design shows the invoice and what happened, with no button. (`paid-invoices`)
58. The Team slice's Home shows time off to answer, timesheets to approve and who is away. Is that what the office looks for about the team each morning? (`team-home`)
59. Is a shift one line a day for each person (start, finish, the van or place), with the break taken off the paid hours? The roster shows 7 am to 3:30 pm as 8 h. (`team-roster`)
60. Does the office approve timesheets once a week before a pay run, and is "differs from the roster" what it checks? Time sorts the week's timesheets into longer than rostered, shorter, and as rostered. (`team-time`)
61. Do Jo Marsh's own hours go through a timesheet? The design gives timesheets to the 5 people paid by the hour and leaves Jo out. (`team-time`)
62. Is TAFE, the Christmas close and sick leave kept in the same list as annual leave? Time off shows them together, and only annual leave is asked for and answered. (`team-time-off`)
63. When time off is approved for a day with visits booked, do the visits go back to Visits to arrange? The design says so in the undo message. (`team-time-off`)
64. Are a type of work's licence, usual length and price basis what the office sets for it? And is a stock place a van or the warehouse with one person who answers for it? (`jobs-settings`, `stock-settings`)
65. Does a shift carry an unpaid break, so that 7 am to 3:30 pm is 8 h paid? The form to add a shift has the field, and the roster's hours assume it. (`team-roster-add-a-shift`)
66. Is a shift refused on a day the person is away (TAFE, leave), or only warned about? Answered 22 Dec 2026: only warned about. The design names the reason under the day and the button is Add anyway. (`team-roster-refused-liam-is-at-tafe-that-day`)
67. When the office adds time off for someone, is it approved at once with no request to answer, and is the person told? The design says yes to both. (`team-time-off-add-time-off`)
68. Does time off say what happens to the person's van ("Van 1 off the road") and count the visits booked on those days? The form has a Cover field for it. (`team-time-off-add-time-off`)
69. Is one total wanted beside the title of Transfers and of Stocktakes, and of what? A page count counts the rows shown (U51), and these pages are groups that each carry their own count (3 vans to restock, 2 transfers not received), so the design has no count beside the title. (`transfers`, `stocktakes`)

## Invented for the pictures

The ABN (51 824 753 556), the licence number (284719C), the bank details, every phone number and
email address, the 45 or so customer jobs that fill the week, the past work orders and the
invoice numbers are made up. None of them is a guess about the product.
