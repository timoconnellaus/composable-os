// The plumbing business the Tradies CRM mock-ups are drawn for (the walkthrough's Marsh Plumbing &
// Gas), its people, its Customers menu and its texts. The patterns are the gym CRM's: this file
// stands where ironbark.js and chats.js stand there. Loaded after crm.js and message-writer.js.
window.BIZ = {
  business: "Marsh Plumbing & Gas",
  user: "Jo Marsh",
  initials: "JM",
  me: "Jo",
  staff: { JM: "Jo Marsh", PM: "Pat Marsh", DN: "Dale Nguyen", PS: "Priya Shah" },
  now: "Wed 9 Dec, 9:41 am",
  // The Customers slice: its places, each a press the page may answer.
  shell(place, main, o = {}) {
    const side = [
      { icon: "users", label: "Customers", do: "place", arg: "customers" },
      { icon: "square-kanban", label: "Pipelines", do: "place", arg: "pipelines" },
      { icon: "megaphone", label: "Campaigns" },
      { icon: "inbox", label: "Inbox" },
      { icon: "settings", label: "Customer settings", do: "place", arg: "settings" },
    ];
    // Ask AI is off in Tradies until it is drawn for it, as in the walkthrough.
    return P.shell({ business: BIZ.business, user: BIZ.user, initials: BIZ.initials, slice: o.slice ?? "Customers", place, side: o.side ?? side, main }).replace(/<(button|a)\b[^<>]*>(?:<svg\b[^>]*>(?:(?!<\/svg>)[\s\S])*<\/svg>)?(?:<span[^<>]*>)?Ask AI(?:<kbd\b[^>]*>[^<]*<\/kbd>)?(?:<\/span>)?<\/\1>/g, "");
  },
  // The Jobs slice, for the pages that show a job.
  jobsSide: [
    { icon: "house", label: "Home" },
    { icon: "hammer", label: "Work orders", do: "place", arg: "jobs" },
    { icon: "calendar-check", label: "Schedule" },
    { icon: "credit-card", label: "Invoices" },
    { icon: "users", label: "Properties" },
    { icon: "settings", label: "Jobs settings" },
  ],
  settingsTabs: ["Sources", "Pipelines", "Messages"],
  // Every text that is not one person answering another starts and ends with these (the host's words).
  lead: "Marsh Plumbing & Gas: ",
  stop: "Reply STOP to opt out",
  // What can be put into a text, with this customer's own value.
  details(x) {
    return {
      "first name": { group: "The customer", v: MW.first(x.name) },
      "job": { group: "The customer", v: (x.what ?? "Replace hot water system").toLowerCase() },
      "quote total": { group: "The customer", v: x.amount ?? "$2,480.00" },
      "my name": { group: "The business", v: "Jo" },
      "business": { group: "The business", v: "Marsh Plumbing & Gas" },
      "phone": { group: "The business", v: "02 5550 0142" },
      "quote link": { group: "Links", v: "marshplumbing.example/q/" + (x.job ?? "J-1873").replace("J-", "") },
      "booking link": { group: "Links", v: "marshplumbing.example/book" },
      "review link": { group: "Links", v: "marshplumbing.example/review" },
    };
  },
  saved: () => [
    { name: "Quote follow-up", text: "Hi {first name}, it's {my name} from {business}. Just checking you got the quote I sent. Any questions, reply here or call {phone}." },
    { name: "Quote changed", text: "Hi {first name}, I've updated your quote. Here it is: {quote link}" },
    { name: "Quote about to expire", text: "Hi {first name}, your quote is valid until Friday. Want us to book it in? {quote link}" },
    { name: "Thanks after a job", text: "Thanks for having us, {first name}. If anything isn't right, reply here and we'll sort it out." },
  ],
  auto: (from, day, time, text) => ({ dir: "out", kind: "auto", from, day, time, text, status: "Delivered" }),
  hand: (day, time, text, by = "Jo") => ({ dir: "out", kind: "hand", by, day, time, text, status: "Delivered" }),
  got: (day, time, text) => ({ dir: "in", day, time, text }),
  // One customer's conversation.
  chat: (name, mobile, about, msgs = [], o = {}) => ({ person: { name, mobile, about }, msgs, draft: "", details: BIZ.details({ name, ...o }), saved: BIZ.saved(), ...o }),
  // A board card's conversation, made the first time its Text button is pressed.
  cardChat(c, o = {}) {
    const S = App.S;
    S.chats[c.id] ??= BIZ.chat(c.name, c.mobile, o.about, o.msgs ?? [], { what: c.what, amount: c.amount, job: c.job });
    S.chats[c.id].person.about = o.about;
    S.chat = c.id;
  },
  // A card's sheet showing the conversation with its customer, with a way back to the card.
  chatSheet(key, o = {}) {
    const c = App.S.chats[key];
    return P.sheet({ wide: true, title: c.person.name, desc: [c.person.mobile, c.person.about].filter(Boolean).join(" · "), body: `<div class="mc-sheet"><div class="mc-back"><button type="button" class="mc-back-b" data-do="${o.back ?? "chatBack"}" data-name="back to the card">${P.ic("chevron-left")}${P.esc(o.backLabel ?? "Card")}</button></div>${MW.chat(key, { head: false })}</div>` });
  },
  hist: (icon, text, when) => ({ icon, text, when }),
  histList: (list) => `<ul class="c-hist">${list.map((x) => `<li>${P.ic(x.icon)}<div><span>${P.esc(x.text)}</span><span>${P.esc(x.when)}</span></div></li>`).join("")}</ul>`,
};
