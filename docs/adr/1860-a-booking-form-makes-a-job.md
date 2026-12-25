# ADR 1860: A booking form on the website makes a job

Status: accepted for the build, 2026-12-24 (stage 104 step 18). The owner went through the Tradies
CRM recordings on 2026-12-22 and agreed them; in one, a customer books on the website, says yes to
marketing, and the job shows the yes with where, when and the words they were shown.

Builds on [ADR 0720](0720-the-intake-door-one-public-write.md) (the one public write, and a
`destination` another pack offers), [ADR 0721](0721-the-submitters-person-and-certainty.md) (a
submitter's Person) and [ADR 1385](1385-a-screen-reads-other-packs.md) (a screen reads
another pack).

## Context

A Forms form may make a record in another pack (a destination), and no pack yet offers one: Leads
is planned (stage 29 step 6). A trades business takes a booking as a job, not a lead, and a job
needs three things a form does not give it: a title, a site, and a place where staff see what the
customer answered about marketing.

## Decision

1. **A job is an intake destination.** `jobs.job` declares `role: "destination"` with its customer
   as the Person. A form's questions may fill `title`, `description` and **Address given**, and no
   other field: not the site, the price, the stage or the owner. The host sets **Came from** to
   `website`.
2. **A record a form makes is named after the form** where its title is one of the fields a form
   may fill and no question fills it. The published title is used ("Book a plumber"), so staff see
   which form it came through. A title that is not such a field is still refused as missing. This is
   the host's rule, for every destination.
3. **The site is made from the address typed**, by a Jobs automation once the job exists
   (`bookingSite`). The customer's own site at that address is used if there is one: the typed
   words are its name, or its street line and nothing else but its own suburb, state, postcode and
   country, whatever the capitals and whether "Street" or "St". A flat's site is used only if the
   flat was typed. Where two of theirs fit, the job has no site and the
   office chooses. Another customer's site is never used. A site the office has already chosen stays.
   **Address given** keeps what was typed.
4. **The answer to marketing is kept in one place**, the host's consent register, by the form's yes
   or no question. A job keeps no copy. Its page draws the Pipelines pack's own part
   (`pipelines-offers`), the one a card's sheet draws, and lists it only where Pipelines is
   installed (`uses`).
5. **A screen is given the words of the packs it names in `uses`**, as well as its own, so that part
   says "Marketing" on a job as it does on the board.

## Considered

- **A form makes a lead, and staff turn it into a job.** A second step on every booking, and Tradies
  has no Leads.
- **Jobs' own public booking tool.** A second public write beside the one that is reviewed, with its
  own spam checks and caps to keep.
- **The form fills the site.** A form has no address field that makes a record, and a stranger would
  be choosing among sites.

## Consequences

- The form must ask for an **email**: a submitter's Person is made from one (ADR 0721), and with no
  Person there is no job. The recordings' form asks only for a mobile.
- No job is made where several people share the email address (the submission is kept and the admins
  are told), or where the answer is held as spam (it is kept as spam and nobody is told).
- Somebody already on file who books without signing in: a **no** to marketing counts at once, and a
  **yes** stays on the submission for staff to ask about, since an address typed into a public form
  does not prove who typed it (amended 2026-12-24, [ADR 1370](1370-pipelines-follow-ups-and-campaigns.md);
  before, both stayed on the submission and an earlier yes went on being used). The job shows the
  answer in force and where it came from.
- Anyone who types a customer's email puts a job and a site on that customer's record, and a new
  mobile they type stays on the submission. The admins' notice says "From an unconfirmed address"
  and opens the submission; the job itself does not say so, and has no link to it.
- An answer longer than the field it fills is cut to fit, and is whole on the submission.
- Two customers at one address are two sites, one each.
