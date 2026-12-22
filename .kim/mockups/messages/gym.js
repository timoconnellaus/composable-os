// The walk-in gym the message mock-ups are drawn for (the same made-up gym as the CRM mock-ups),
// its people and the texts already sent to and from them.
window.GYM = {
  business: "Ironbark Strength",
  user: "Dana Whitlock",
  me: "Dana",
  initials: "DW",
  shell(place, main) {
    const side = [
      { icon: "users", label: "Everyone" },
      { icon: "id-card", label: "Memberships" },
      { icon: "square-kanban", label: "Pipelines" },
      { icon: "megaphone", label: "Campaigns", do: "place", arg: "campaigns" },
      { icon: "inbox", label: "Inbox", do: "place", arg: "inbox" },
      { icon: "settings", label: "Member settings", do: "place", arg: "settings" },
    ];
    return P.shell({ business: GYM.business, user: GYM.user, initials: GYM.initials, slice: "Members", place, side, main });
  },
  // What can be put into a text, with this person's own value.
  details(x) {
    return {
      "first name": { group: "The person", v: MW.first(x.name) },
      "next class": { group: "The person", v: x.next ?? "Thu 10 Dec, 6 pm" },
      "my name": { group: "The gym", v: "Dana" },
      gym: { group: "The gym", v: "Ironbark" },
      "free trial link": { group: "Links", v: "ironbark.example/trial" },
      "timetable link": { group: "Links", v: "ironbark.example/classes" },
    };
  },
  saved: () => [
    { name: "After an enquiry call", text: "Hi {first name}, it's {my name} from {gym}. Good to talk today. You can book a free trial class here: {free trial link}" },
    { name: "Missed you at class", text: "Hi {first name}, we missed you at class. Want me to book you into another one this week?" },
    { name: "Trial follow-up", text: "Hi {first name}, how did you find your first class? Any questions, just reply here. {my name}" },
    { name: "Where to park", text: "There's free parking on Foundry Lane after 5 pm, and the door is the roller door at number 12." },
  ],
  auto: (from, day, time, text) => ({ dir: "out", kind: "auto", from, day, time, text, status: "Delivered" }),
  camp: (from, day, time, text) => ({ dir: "out", kind: "campaign", from, day, time, text, status: "Delivered" }),
  hand: (day, time, text, by = "Dana") => ({ dir: "out", kind: "hand", by, day, time, text, status: "Delivered" }),
  got: (day, time, text) => ({ dir: "in", day, time, text }),
  chats() {
    const { auto, camp, hand, got } = GYM;
    const c = (name, mobile, about, msgs, o = {}) => ({ person: { name, mobile, about }, msgs, draft: "", details: GYM.details({ name, ...o }), saved: GYM.saved(), ...o });
    return {
      aroha: c("Aroha Ngata", "0491 570 110", "Enquiries: Came to trial", [
        auto("Free trial booked", "Tue 1 Dec", "2:15 pm", "Ironbark Strength: You're booked for a free trial class, Thu 3 Dec at 6 pm. 12 Foundry Lane, Marrickville. Reply STOP to stop"),
        auto("Class reminder", "Thu 3 Dec", "4:00 pm", "Ironbark Strength: See you at 6 pm today for your free trial. Wear what you'd train in and bring water. Reply STOP to stop"),
        got("Thu 3 Dec", "4:12 pm", "Thanks! Is there parking?"),
        hand("Thu 3 Dec", "4:20 pm", "Yes, free on Foundry Lane after 5 pm. See you soon"),
        camp("Beginners block", "Mon 7 Dec", "10:02 am", "Ironbark Strength: Hi Aroha, our beginners block starts Mon 14 Dec, 6 pm. Reply YES for a place. Reply STOP to stop"),
        got("Today", "8:41 am", "Yes please! Can my sister come too?"),
      ], { unread: true }),
      kirra: c("Kirra Thompson", "0491 570 129", "Enquiries: Came to trial", [
        auto("Free trial booked", "Fri 4 Dec", "9:30 am", "Ironbark Strength: You're booked for a free trial class, Sat 5 Dec at 8 am. 12 Foundry Lane, Marrickville. Reply STOP to stop"),
        hand("Mon 7 Dec", "11:05 am", "Hi Kirra, how did you find Saturday's class? Any questions, just reply here. Sam", "Sam"),
        got("Yesterday", "7:52 pm", "Loved it. What does a membership cost if I come twice a week?"),
      ], { unread: true }),
      leila: c("Leila Haddad", "0491 570 142", "Enquiries: Trial booked", [
        auto("Free trial booked", "Yesterday", "5:48 pm", "Ironbark Strength: You're booked for a free trial class, Sat 12 Dec at 8 am. 12 Foundry Lane, Marrickville. Reply STOP to stop"),
      ]),
      ben: c("Ben Ashworth", "0491 570 185", "Enquiries: Trial booked", [
        auto("Free trial booked", "Mon 7 Dec", "12:10 pm", "Ironbark Strength: You're booked for a free trial class, Fri 11 Dec at 6 am. 12 Foundry Lane, Marrickville. Reply STOP to stop"),
        got("Mon 7 Dec", "12:14 pm", "Great, see you Friday"),
      ]),
      hannah: c("Hannah Weiss", "0491 570 163", "Enquiries: Contacted", []),
      noah: c("Noah Petrovic", "0491 570 133", "Enquiries: New", []),
      jessica: c("Jessica Nguyen", "0491 570 156", "Enquiries: New", [
        hand("Tue 8 Dec", "3:40 pm", "Hi Jessica, it's Dana from Ironbark. Thanks for your message on the website. Would you like to come and try a class this week?"),
      ]),
      grace: c("Grace O'Neill", "0491 570 171", "Enquiries: Contacted", [
        hand("Mon 2 Nov", "10:20 am", "Hi Grace, it's Dana from Ironbark. Good to meet you at the desk today. Want me to book you a free trial class?"),
        camp("Spring open day", "Tue 3 Nov", "9:00 am", "Ironbark Strength: Open day this Saturday, 8 am to 12 pm. Bring a friend and try any class free. Reply STOP to stop"),
        got("Tue 3 Nov", "9:06 am", "STOP"),
      ], { blocked: "Grace asked for no texts on Tue 3 Nov." }),
    };
  },
};
