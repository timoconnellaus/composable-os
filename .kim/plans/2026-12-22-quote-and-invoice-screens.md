# Quote and invoice screens, and the customer's page

Mockups only. Nothing here is agreed, and no product code changed. The owner has not seen these
yet: there was no interview, so every choice below is a first proposal with its reason.

The mockups are in `.kim/mockups/quotes-and-invoices/`. Each is one page that works at 1280 and at
390 wide, in the Tradies theme and the app's real shell, with the business and people the other
Tradies mockups use (Marsh Plumbing & Gas).

## What is drawn

| File | What it shows | Kind and width |
| --- | --- | --- |
| `quotes-to-send.html` | The Quotes queue, with one draft open and "Send quote to Marcus Bell" | Day's-work, wide |
| `write-a-quote.html` | Writing a quote: customer, lines, deposit, valid until, note | Editor, wide |
| `quote-waiting-on-the-customer.html` | A sent quote: when it was emailed, withdraw it, or change it and send again | Day's-work, wide |
| `quote-accepted.html` | An accepted quote: what happened, what is invoiced and what is left, "Make the final invoice" | Day's-work, wide |
| `final-invoice-to-send.html` | The Invoices queue already drawn, with a final invoice that takes off the deposit | Day's-work, wide |
| `change-an-invoice.html` | The same editor on an invoice, with lines the job wrote | Editor, wide |
| `customer.html` | One customer as staff see them: quotes waiting, unpaid and overdue invoices, open jobs | Record page, standard |
| `customers-quote.html` | The quote as the customer opens it from the email, with accept and decline | Public page, narrow |
| `customers-quote-accepted.html` | The same page after accepting, asking for the deposit | Public page, narrow |
| `customers-invoice.html` | The invoice as the customer opens it, with what is owed and Pay | Public page, narrow |

On a phone, `quotes-to-send` shows the list. The other three queue pages show the open quote or
invoice as its own page with a way back, as the drawn Invoices screens do.

## How "customer page" was read

The request was "quote and invoice screens and customer page". It could mean the customer's record
in the staff app, or the page a customer opens from an email. Both are drawn.

## Choices made, each with its reason

1. **Quotes is its own item in the Jobs menu, above Invoices.** Invoices already sits there with
   the tabs To send, Unpaid and Paid. Quotes gets To send, Sent, Accepted and Not accepted.
2. **A queue is grouped by what is holding it up,** as the work orders and invoices are. Sent
   quotes: expiring this week, then the rest. Accepted quotes: deposits not paid, visits to book,
   final invoices to make.
3. **The sheet is the one already drawn for an invoice.** A quote reuses it with "Quote for",
   "Valid until" and a deposit line. The customer's page shows the same sheet.
4. **One editor for a quote and an invoice.** Only the last card differs: a quote has its deposit
   and valid-until date, an invoice has payment terms and ways to pay.
5. **The editor has no preview of its own.** Saving returns to the queue, which shows the sheet
   with the Send button. That is the preview E6 asks for.
6. **A line the job wrote is read-only on an invoice,** marked "From the job". Staff take it off
   whole. This follows the model (a billable line is claimed once and never edited on the draft).
7. **A draft shows "Draft" where its number will be.** The model gives a number only when a quote
   is sent or an invoice is issued.
8. **Staff cannot accept a quote for a customer.** The model allows only the customer, by the
   link. So a sent quote has no main button, only "Withdraw the quote" and "Change and send
   again".
9. **The customer's pages wear the business's look, not the staff app's theme** (ADR 1041). They
   are drawn in the default theme until a client's brand is set.
10. **The customer's record follows the agency's page:** number cards, then lists by what needs
    doing, with contact, where invoices go, payment terms and the site beside them.

## Working defaults the owner can still change

The owner has not answered these. On 2026-12-22 the first option of each was taken as the working
default, so the mockups stand as drawn until the owner says otherwise.

1. **"Customer page" was read both ways,** and both are drawn. The owner may have meant one.
2. **The quote tabs are To send, Sent, Accepted and Not accepted.** "Waiting on the customer" says
   more than "Sent", but four tabs then run past a phone's width.
3. **A sent quote has no reminder and no main button.** The model has reminders for overdue
   invoices only. If quotes get one, a sent quote gains a main button.
4. **Staff screens say "Customer's reference".** The shared model (stage 129, proposed) makes the
   printed label a setting with the default "Your reference". That reads oddly to staff, so the
   document prints the setting and the staff screens keep their own label.
5. **An invoice is sent in one step.** "Send invoice to …" issues (numbers) the invoice and sends
   it, as the drawn screens already say.
6. **A draft shows "Draft" where its number goes** (see the next section).

## Where these differ from what is already drawn

- The drawn agency invoice shows its number (INV‑1042) before it is sent. By the model it has none
  until it is issued. These mockups show "Draft" there; the drawn frames would need the same.
- The Jobs menu gains Quotes.

## Not drawn

- A credit note, voiding an invoice and the overdue list (stage 35 names them).
- The Not accepted tab, and a quote that has expired or been declined.
- The customer's quotes and invoices inside My account.
- Dark mode.
- The second party on a document ("on behalf of", proposed in stage 129). The agency invoice
  already drawn shows one as "c/-".

## How they were made

`src/extract-shell.mjs` reads the top bar, slices, side menu and tabs out of the Tradies mockups
the code drew (`.kim/mockups/trade`). `src/parts.mjs` writes the shared parts' markup with the
library's own classes. `src/build.mjs` holds the ten pages and their words. `mockup.css` adds page
scaffolding and the line editor's grid, with theme tokens only.

    node .kim/mockups/quotes-and-invoices/src/build.mjs

Checks run: every page screenshotted at 1280 and 390 with nothing running off the side; every
class resolves in the shared stylesheets; every word through the `avoid-ai-writing` detector
(clean) and read against U38 to U42.

## Next, once the owner has agreed the design

1. Rounds with the owner on the working defaults above (the `design-screens` skill).
2. The FigCraft frames in `design/apps/trade.figcraft`, drawn from the agreed mockups. (2026-12-24: FigCraft is gone, ADR 1830, so there are no frames to draw. The build follows the
   agreed mock-ups, ADR 1770.)
3. The screens belong to the Invoicing pack (stage 35 step 10), which is not built. Tradies would
   declare where they sit in its menu.
4. Record the agreed screens in `skills/product-tradies/SKILL.md`.
