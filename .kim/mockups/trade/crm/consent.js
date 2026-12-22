// Whether a customer has said yes to marketing (service reminders and offers, by text and email).
// One yes, as the trade and CRM apps checked do it (Jobber, HubSpot, Housecall Pro): an unticked box
// on the booking form, or an answer staff record; kept with who, when, where and the words shown.
// Messages about a quote, a job or an invoice never need it. Stands where the gym's offers.js stands.
window.Consent = {
  // What a follow-up or a campaign is about: this decides who may get it.
  SERVICE: "Their quote or job",
  MARKETING: "A service reminder or an offer",
  box: "Send me service reminders and offers by text and email",
  question: "Can we send you service reminders and offers by text and email?",
  who: (about) => (about === Consent.MARKETING ? "Only to customers who said yes to marketing" : "Goes to every customer on this step"),
  // An answer as it is kept: a is "yes", "no" or "out" (the customer opted out themselves).
  answer: (a, how, when, words) => ({ a, how, when, words: words ?? (a === "out" ? "" : Consent.box) }),
  yes: (c) => c.marketing?.a === "yes",
  // Why a marketing message does not go to this customer.
  why: (c) => (c.marketing?.a === "out" ? "Opted out" : c.marketing?.a === "no" ? "Said no to marketing" : "Not asked about marketing"),
  words: (m) => (!m?.a ? "Not asked" : `${m.a === "yes" ? "Yes" : m.a === "no" ? "No" : "Opted out"} · ${m.how} · ${m.when}`),
  // The line on a customer, with a way to record an answer when nobody has asked. After a customer
  // opts out themselves, only they can opt back in.
  row(c) {
    const m = c.marketing;
    return `<div class="c-reach" data-name="marketing"><span>Marketing</span><span>${P.esc(Consent.words(m))}${m?.a === "yes" ? `<span class="c-xs c-muted" style="display:block">Shown: “${P.esc(m.words)}”</span>` : ""}</span>${m?.a ? "" : P.btn("Record answer", { size: "sm", do: "consentAsk", name: "record answer" })}</div>`;
  },
  dialog(c) {
    return P.dialog({ title: "Marketing", desc: `Ask ${c.name.split(" ")[0]}: “${Consent.question}”`, footer: P.btn("No", { do: "consentRecord", arg: "no", name: "record no" }) + P.btn("Yes", { variant: "default", do: "consentRecord", arg: "yes", name: "record yes" }) });
  },
};
