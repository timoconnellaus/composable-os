# The CRM for Tradies, as mock-ups

22 December 2026. Mock-ups and recordings only, on `timoconnellaus/tradies-walkthrough`. No app code.

The owner decided Tradies gets the CRM in its first version: the gym's CRM, set up for a tradie.
These pages are made from the gym CRM mock-ups' own parts (`.kim/mockups/gym/crm` on the
`gym-crm-mockups` branch, copied into `.kim/mockups/trade/crm`), so the board, the card, the
conversation and the follow-ups are the approved patterns. What changes is the boards, their steps,
the words and what moves a card.

## The pages and recordings, in the order to show them

| Page | Recordings |
| --- | --- |
| `1-quotes-board` | Sending a quote adds a card · Follow up a quote · A customer accepts a quote |
| `2-past-customers-and-marketing` | A customer says yes to marketing · A reminder skips a customer who said no · Record a yes over the phone |
| `3-make-it-your-own` | Make the board your own · Start another board |

The business is the walkthrough's Marsh Plumbing & Gas, with Jo Marsh in the office. The CRM is a
new slice, Customers, with the gym's places: Customers, Pipelines, Campaigns, Inbox, Customer
settings. Steps for the recordings are in `.kim/walkthrough/trade-crm/flows`.

## What a tradie gets

**Quotes** (Quote sent, Followed up, Wants changes; ends Accepted or Declined). Sending a quote from
a job adds the card. The customer accepting or declining moves it. Followed up and Wants changes
are moved by hand. A card that has had no contact is marked quiet, as at the gym.

**Past customers** (Job done, Service due; ends Booked again or No contact). A paid invoice adds
the card. A service coming due moves it to Service due. A new booking moves it to Booked again.

**A third template, Agencies and builders** (To contact, Met, Price list sent; ends Sending us work
or Not now), for winning new accounts. It is offered under New pipeline and is not switched on.

## A card and its job

The job keeps the work: the quote, the visits, the invoice. The card keeps the follow-up with the
customer: its step, who looks after it, the texts and the history.

- The card shows its job in a block (number, what it is, the quote total, its status) with "Open job".
- The job has a Pipelines panel (the pipeline, the step, how long, who looks after it) with "Open card".
- The amount on a card is read from the job's quote. The card holds no money of its own.

## Where I would do it differently from the reuse review

The review's three points stand: chase quotes, stay in touch with past customers, and a new enquiry
stays a job. A booking request from the website makes a job, not a card. Four differences:

1. **A card for each quote, not each customer.** The gym has one open card for a person on a
   pipeline. A customer can have two quotes out, and each needs chasing.
2. **The quote total is on the card.** The gym keeps money off a card. A tradie chases the big
   quote first, so the total is shown, read from the job.
3. **Nobody adds a card to Quotes by hand.** There is no "New" button on the board. Sending the
   quote is the only way on, so the board and the jobs cannot disagree.
4. **Agencies and builders** is the one board whose cards have no job behind them.

## Made for them, and theirs to change

Drawn in `3-make-it-your-own`: rename a step, add one, order them, remove one, choose what moves a
card to each step, change what each step sends and when, and start another pipeline from a template
or from blank.

What the gym mock-ups lock, and this opens:

- **When a follow-up goes out.** At the gym a follow-up's wait is fixed once added: it is removed
  and added again. Here the wait is a list on each row.
- **Steps and follow-ups on one page.** The gym draws them as two pages whose tabs do not work.
  Here they are two tabs of one pipeline, saved together.
- **Removing a step that has cards.** The gym does not draw it. Here it asks where the cards go and
  says its follow-ups will stop.

Still locked, on purpose: follow-ups always stop when the card moves or the customer opts out, and
what moves a card is picked from a list (it is not a rule builder).

## Marketing consent: the standard way

Checked on 22 Dec against each app's own help pages and ACMA's guidance.

**What is standard.** One yes to marketing, not two. The apps checked ask it with a box on the
enquiry or booking form, or staff record it (Tradies asks with buttons: see the rule below). Messages about a quote, a job, a visit or an invoice go to
everyone and need no yes. Marketing email carries an unsubscribe link and a marketing text says
"Reply STOP"; both work by themselves, and after a customer opts out staff cannot opt them back in.
None of the six apps asks on the invoice or payment page, and none has separate choices for
reminders and offers.

**So the two ideas from the first brief are dropped:** the question on the invoice, and reminders
and offers as two choices.

**What is drawn.**

- The booking form asks one question, "Can we send you service reminders and offers by text and
  email?", with a Yes and a No button and "You can opt out at any time." The booking goes through
  either way.
- The customer's record keeps the answer with where, when and the words shown.
- Staff can record an answer given on the phone or in person ("Record answer").
- A follow-up says what it is about: "Their quote or job" goes to every customer on the step; "A
  service reminder or an offer" goes only to customers who said yes.
- Follow-ups lists what was not sent and why: said no, not asked, or opted out.
- A customer who opted out has no "Record answer" button. Only they can opt back in.

**The rule for asking a customer (the owner, 22 Dec). Build it this way.**

- Every form a customer fills in asks the marketing question as a question with two buttons, Yes
  and No. Never a tick box.
- Neither answer is chosen for the customer.
- The question must be answered. It follows the forms rule: no "required" mark, the button stays
  active, and a form sent without an answer goes to the question and says "Choose Yes or No".
- The booking, enquiry or quote goes through whichever they pick. A No is kept as a no, with where,
  when and the words shown, the same as a yes.
- It is the same component and the same rule as the gym's enquiry form (the Pipelines pack's offers
  question). Only the words differ, and they come from the product's words.
- When staff record an answer given on the phone or in person, they get the same two buttons.

**Where the gym's version is unusual, and this uses the usual way.**

- The gym's yes is for offers by text only. The usual way is one yes for marketing, text and email.
- The gym has a setting to count accepted terms as a yes (off, needs legal advice). Not drawn here.

**The check-up reminder question.** "Fine without a tick box" is right only with a condition.
ACMA says inferred consent needs a provable, ongoing relationship (a subscription, an account, a
membership) and "does not cover sending messages after someone has just bought something from your
business". A dentist's regular patient or a customer on a service plan plausibly fits. A customer
from one job does not. So "your service is due, book here" is drawn as needing the yes. A reminder
of a visit already booked needs none. If it is marketing it also needs the business's name and a
way to opt out. ACMA has no page on this exact case.

**The apps checked.**

| App | What it does | Page |
| --- | --- | --- |
| Jobber | A marketing box on the request and booking form. A campaign unsubscribe does not stop quotes, invoices or reminders | <https://help.getjobber.com/en/articles/requests-and-bookings-settings/> · <https://help.getjobber.com/hc/en-us/articles/19885016029207-Campaigns-Marketing-Tools> |
| HubSpot | A status for each contact (subscribed, unsubscribed, not specified), a box on forms, a history of who changed it and when | <https://knowledge.hubspot.com/contacts/how-do-subscription-preferences-and-types-work> · <https://knowledge.hubspot.com/marketing-email/resubscribe-contacts-to-your-marketing-emails> |
| Housecall Pro | Marketing status for each customer; job messages go whatever it is. It asks by text ("Reply Y"), which ACMA does not allow | <https://help.housecallpro.com/en/articles/9424283-campaigns-marketing-compliance> |
| ServiceM8 | No marketing consent. Says it is not for marketing and to use a separate tool. Service reminders are an automation with no consent step | <https://support.servicem8.com/questions/notifications/can-servicem8-send-marketing-messages-or-bulk-sms-to-customers.md> · <https://support.servicem8.com/hc/en-us/articles/212550886-Badge-Follow-Up-Automation> |
| Tradify | No marketing consent. Service reminders by email, switched on by staff for each one | <https://help.tradifyhq.com/hc/en-us/articles/14636758153753-Export-Customer-Details-to-Create-an-Email-Blast> · <https://help.tradifyhq.com/hc/en-us/articles/33060977605657> |
| Simpro | Maintenance notifications when an asset is due. Little else found | <https://helpguide.simprogroup.com/Content/Service-and-Enterprise/Maintenance-Notification-Forms-Setup.htm> |
| ACMA | Consent, inferred consent, what to keep, unsubscribe within 5 working days, no message to ask for consent | <https://www.acma.gov.au/avoid-sending-spam> · <https://www.acma.gov.au/dealing-with-spam> · <https://www.acma.gov.au/telemarketing-and-e-marketing-common-issues-and-mistakes> |

**Not confirmed from the apps' own pages.** Nearly everything about Simpro. Jobber's form default
for Australia, and whether its form answer is checked before a campaign sends. What ServiceM8's
text unsubscribe blocks. Whether Tradify's reminder emails have an unsubscribe. Whether a business
may tick the box for the customer (ACMA warns consumers about ticked boxes; no rule for businesses
was found). ACMA's consent guide would not load.

**Needs legal advice.**

- Whether a service-due reminder to a customer from one job is marketing, and whether inferred
  consent can ever cover it.
- The words shown with the question, and how long a yes lasts.
- Whether asking for a review after a job is marketing. Not researched, and not drawn.
- Sender name on texts: "Reply STOP" does not work from a sender shown as a business name.
- Phone calls to past customers about a service are telemarketing, with their own rules (the Do Not
  Call Register). No call task is drawn on Service due for that reason.

## Words

Every screen was gone through with the `ux-writing` skill and the wording rules (U38 to U41). The
gym's words are kept where they fit (Looked after by, Quiet, Follow-ups, Coming up). Changed for
Tradies: "the customer" for "the person"; "Type" for the follow-up's "What"; "Add ending" for "Add
an ending"; "The customer opts out" for "asks for no more messages"; "Describe the task" for "Say
what the task is". Forms follow the Tradies rule: only "(optional)" is marked, the button is always
live, and a missed field says what it needs.

## Not drawn

Customers (the list), Campaigns, Inbox, Sources and Messages settings (quiet hours, how often,
follow-ups off until switched on) are the gym's and are not redrawn. Phone widths and dark are not
drawn. Crews see no pipeline by default; that is a setting on each pipeline.

## Questions for the owner

1. On Quotes, is it a card for each quote, or one card for each customer?
2. Service-due reminders are drawn as needing the marketing yes. The trade apps send them to
   everyone. Which way, once there is legal advice?
3. Should the same question also be on the page where a customer accepts a quote?
4. Should the thanks text after a job ask for a review? It may count as marketing.
