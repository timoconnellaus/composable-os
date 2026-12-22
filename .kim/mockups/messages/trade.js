// The trade businesses the message mock-ups are drawn for: the plumbing business the Tradies pages
// on main use, and an electrician with no agency work, to show the same window suits any trade.
window.TRADE = {
  marsh: {
    business: "Marsh Plumbing & Gas", user: "Jo Marsh", me: "Jo", initials: "JM", tech: "plumber",
    side: [
      { icon: "house", label: "Home" }, { icon: "clipboard-list", label: "Work orders" }, { icon: "calendar", label: "Schedule" },
      { icon: "file-text", label: "Invoices" }, { icon: "map-pin", label: "Properties" }, { icon: "settings", label: "Jobs settings" },
    ],
  },
  bright: {
    business: "Brightside Electrical", user: "Mel Okafor", me: "Mel", initials: "MO", tech: "electrician",
    side: [
      { icon: "house", label: "Home" }, { icon: "clipboard-list", label: "Jobs" }, { icon: "calendar", label: "Schedule" },
      { icon: "file-text", label: "Invoices" }, { icon: "map-pin", label: "Properties" }, { icon: "settings", label: "Jobs settings" },
    ],
  },
  shell(b, place, main) {
    return P.shell({ trade: true, business: b.business, user: b.user, initials: b.initials, slices: ["Today", "Jobs", "Stock", "Team"], slice: "Jobs", place, side: b.side, main });
  },
  saved: (b) => [
    { name: "Offer two times", starter: true, when: "Arranging a first visit time", text: "Hi {first name}, it's {my name} from {business}. {asked by} asked us to fix your {job}. Can we come {first time}, or {second time}?" },
    { name: "Offer another time", starter: true, text: "No problem {first name}. Can we come {first time} instead?" },
    { name: "Confirm the time", starter: true, text: "Thanks {first name}, you're booked for {first time}. Your " + b.tech + " will text when they are on the way." },
    { name: "Running late", starter: true, when: "Running late for a visit", text: "Hi {first name}, your " + b.tech + " from {business} is running late and will arrive about {arrival time}. Reply here if that no longer suits." },
    { name: "We tried to call", text: "Hi {first name}, {my name} from {business} here. I tried to call about your {job}. When is a good time to ring?" },
    { name: "Parking and access", text: "Hi {first name}, is there parking out the front, and will someone be home to let us in?" },
  ],
  auto: (from, day, time, text) => ({ dir: "out", kind: "auto", from, day, time, text, status: "Delivered" }),
  hand: (by, day, time, text) => ({ dir: "out", kind: "hand", by, day, time, text, status: "Delivered" }),
  got: (day, time, text) => ({ dir: "in", day, time, text }),
};
