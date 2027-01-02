// The 5:30 pm rush: 100 of the demo gym's members, each signed in as themselves, open the
// timetable and book a class within one minute. It prints how long they waited, and stops with an
// error when anyone got no answer, a class took more people than it holds, or a booking was lost.
//
//   node e2e-gym/rush.mjs [people] [seconds]
//
// Needs a gym freshly filled and up (`node e2e-gym/server.mjs`, then the tests' global setup): one
// with a waiver published refuses everybody who has not agreed to it. Its bookings stay.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AUTH = join(import.meta.dirname, ".auth");
const baseURL = process.env.GYM_URL ?? `http://localhost:${process.env.GYM_PORT ?? 5190}`;
const PEOPLE = Number(process.argv[2] ?? 100);
const SECONDS = Number(process.argv[3] ?? 60);
/** How many of a day's classes the rush is for: few enough that some fill up. */
const CLASSES = 8;
/** A date of the gym's own, so many days from today: each opens the day they want, as the app does. */
const dayAhead = (days) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "Australia/Sydney",
  });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const post = (path, cookie, body) =>
  fetch(baseURL + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: baseURL,
      ...(cookie ? { cookie } : {}),
      "idempotency-key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
async function op(name, input, cookie) {
  const response = await post(`/api/v1/op/${name}`, cookie, input);
  const body = await response.json();
  if (!response.ok) throw new Error(`${name}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.data;
}
const owner = JSON.parse(readFileSync(join(AUTH, "owner.json"), "utf8"))
  .cookies.map((c) => `${c.name}=${c.value}`)
  .join("; ");

/** The newest code sent to an address, once there is one. */
async function codeFor(email) {
  for (let tries = 0; tries < 100; tries++) {
    const mail = readFileSync(join(AUTH, "mail.jsonl"), "utf8").split("\n").filter(Boolean);
    const sent = mail.map((line) => JSON.parse(line)).filter((m) => m.to.includes(email));
    const code = /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? "")?.[1];
    if (code) return code;
    await pause(300);
  }
  throw new Error(`No code came for ${email}`);
}
async function signIn(email) {
  const sent = await post("/api/customer-auth/email-otp/send-verification-otp", null, {
    email,
    type: "sign-in",
  });
  if (!sent.ok) throw new Error(`${email}: ${await sent.text()}`);
  const answer = await post("/api/customer-auth/sign-in/email-otp", null, {
    email,
    otp: await codeFor(email),
  });
  if (!answer.ok) throw new Error(`${email}: ${await answer.text()}`);
  return answer.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

// The people: whoever has a membership and an email address, one for each.
const held = await op("record.list", { object: "memberships.membership", limit: 200 }, owner);
const ids = [...new Set(held.items.map((m) => m.values.person))];
const members = [];
async function gather() {
  for (let id = ids.shift(); id && members.length < PEOPLE; id = ids.shift()) {
    const person = await op("person.get", { id }, owner);
    const email = person.emails?.find((one) => one.primary)?.email ?? person.emails?.[0]?.email;
    if (!email || members.length >= PEOPLE) continue;
    const member = { email, cookie: "" };
    members.push(member);
    member.cookie = await signIn(email);
  }
}
await Promise.all([gather(), gather(), gather(), gather()]);
console.log(`${members.length} members signed in`);

// A class that needs something brought asks them how they have it first; this is about places.
const types = await op("record.list", { object: "bookings.classtype", limit: 200 }, owner);
const gear = new Set(types.items.filter((t) => t.values.gear?.length).map((t) => t.id));

// Everyone at once, spread over the minute, rather more of them near the start.
const took = { timetable: [], book: [] };
const answers = {};
const failed = [];
const booked = new Map();
const timed = async (what, call) => {
  const from = performance.now();
  const answer = await call();
  took[what].push(performance.now() - from);
  return answer;
};
const start = performance.now();
await Promise.all(
  members.map(async ({ email, cookie }, n) => {
    await pause((n / members.length) ** 1.2 * (SECONDS - 5) * 1000);
    try {
      const { classes } = await timed("timetable", () =>
        op("x.bookings.timetable", { day: dayAhead((n % 3) + 2), days: 1, limit: 100 }, cookie),
      );
      // One of the next few they might book: nothing needed first, and open to them now.
      const open = classes.filter(
        (c) =>
          c.state === "scheduled" &&
          !c.turnUp &&
          !c.askFirst &&
          !gear.has(c.classType) &&
          c.needs?.met !== false &&
          (!c.opensAt || Date.parse(c.opensAt) < Date.now()) &&
          Date.parse(c.startsAt) > Date.now(),
      );
      if (!open.length)
        answers["nothing open to them"] = (answers["nothing open to them"] ?? 0) + 1;
      // Refused (out of classes for the week, something to bring else first): they try the next one.
      for (let tries = 0; tries < Math.min(open.length, 4); tries++) {
        const pick = open[(n + tries) % Math.min(open.length, CLASSES)];
        const answer = await timed("book", () =>
          op("x.bookings.book", { classId: pick.id }, cookie),
        );
        const said = answer.reason ? `${answer.result}: ${answer.reason}` : answer.result;
        answers[said] = (answers[said] ?? 0) + 1;
        if (answer.result === "booked") booked.set(pick.id, (booked.get(pick.id) ?? 0) + 1);
        if (answer.result !== "refused" || answer.reason === "used_up") break;
      }
    } catch (error) {
      failed.push(`${email}: ${error.message}`);
    }
  }),
);
const seconds = ((performance.now() - start) / 1000).toFixed(1);
const at = (list, part) =>
  Math.round(list.toSorted((a, b) => a - b)[Math.ceil(list.length * part) - 1] ?? 0);
console.log(`${members.length} people in ${seconds} s:`, answers);
for (const [what, list] of Object.entries(took)) {
  console.log(`  ${what}: half under ${at(list, 0.5)} ms, 95% under ${at(list, 0.95)} ms`);
}

// What the gym holds afterwards: no class over its places, and every booking there.
for (const [id, count] of booked) {
  const { values, title } = await op("record.get", { object: "bookings.class", id }, owner);
  const there = await op(
    "record.list",
    { object: "bookings.booking", filter: { field: "class", op: "eq", value: id }, limit: 200 },
    owner,
  );
  const places = there.items.filter((b) => ["booked", "attended"].includes(b.values.state)).length;
  console.log(`  ${title}: ${places} of ${values.places} places, ${count} taken in the rush`);
  if (places > values.places) failed.push(`${title} holds more people than it has places`);
  if (places < count) failed.push(`${title} lost a booking`);
}
if (failed.length) {
  console.error(failed.slice(0, 10).join("\n"));
  process.exitCode = 1;
}
