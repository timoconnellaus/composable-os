// A grading day at a gym (stage 175, "Done when"): the coach makes an event a grading for the
// juniors, and a child who is ready is invited. Their parent books them in, and can't book in the
// other child, who isn't invited, until the gym opens it to everybody. The coach passes the child
// however many press; the parent sees the belt, the coach's note and a certificate with the name as
// it is today. Another family sees none of it, and the certificate stops opening once the parent is
// no longer linked.
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  type Actor,
  type Customer,
  type ProductHost,
  productHost,
} from "../../src/testing/index.ts";

const HOUR = 3_600_000;
const ZONE = "Australia/Sydney";

interface Mine {
  people: {
    personId: string;
    sets: {
      level: { name: string; standingId: string } | null;
      history: { name: string; certificate: boolean; passed: boolean }[];
      lastGrading: { passed: boolean; note: string | null } | null;
    }[];
  }[];
}
interface Day {
  people: {
    person: { id: string };
    ready: boolean;
    invitation: { id: string; declined: boolean } | null;
    ticket: string;
    result: { id: string; passed: boolean } | null;
  }[];
}
interface Invitations {
  invitations: { id: string; personId: string; booked: boolean; declined: boolean }[];
}

let gym: ProductHost;
let coach: Actor;
let parent: Customer;
let stranger: Customer;
let leo: string;
/** What makes the parent Leo's. */
let linked: string;
let ava: string;
let eventId: string;
let ticketTypeId: string;
let gradingId: string;
let setId: string;
let orange: string;
const skills: string[] = [];

const day = () => coach.call<Day>("x.levels.grading", { eventId });
const onList = async (personId: string) =>
  (await day()).people.find((one) => one.person.id === personId);
const invited = async (who: Customer) =>
  (await who.call<Invitations>("x.levels.myGradings")).invitations;
const lines = (personId: string) => ({ lines: [{ ticketTypeId, people: [{ personId }] }] });
/** Books them in from the website, which costs nothing, and waits until they have their ticket. */
const book = async (personId: string) => {
  const order = await parent.call<{ id: string }>("x.ticketing.orderStart", lines(personId));
  await parent.call("order.checkout", { id: order.id, returnUrl: "https://gym.test/thanks" });
  await vi.waitFor(async () => expect((await onList(personId))?.ticket).toBe("booked"), {
    timeout: 20_000,
    interval: 200,
  });
};
const certificate = { object: "levels.standing" };
const childOf = async (who: Customer, personId: string) =>
  (await who.call<Mine>("x.levels.mine")).people.find((one) => one.personId === personId)?.sets[0];

beforeAll(async () => {
  gym = await productHost("gym");
  const role = gym.roles.staffmember;
  if (!role) throw new Error("the gym has a coach role");
  coach = role;
  await gym.admin.call("order.settings.update", {
    currency: "AUD",
    returnOrigins: ["https://gym.test"],
  });
  parent = await gym.customer("parent");
  stranger = await gym.customer("stranger");
  const child = async (givenName: string) => {
    const { id } = await gym.admin.call<{ id: string }>("person.create", {
      givenName,
      familyName: "Nair",
    });
    const link = await gym.admin.call<{ id: string }>("person.link.add", {
      guardianId: parent.personId,
      dependantId: id,
    });
    return { id, link: link.id };
  };
  ({ id: leo, link: linked } = await child("Leo"));
  ({ id: ava } = await child("Ava"));
  const { set } = await gym.admin.call<{
    set: { id: string; levels: { id: string; skills: { id: string }[] }[] };
  }>("x.levels.save", {
    name: "Juniors",
    kind: "levels",
    style: "belt",
    levels: [
      { name: "Yellow belt", color: "#ffd43b" },
      {
        name: "Orange belt",
        color: "#ff8a3d",
        movedBy: "grading",
        skills: [{ name: "Forward roll" }, { name: "Front stance" }],
      },
      { name: "Green belt", color: "#2fa35a", movedBy: "grading" },
    ],
  });
  setId = set.id;
  orange = set.levels[1]?.id ?? "";
  skills.push(...(set.levels[1]?.skills ?? []).map((skill) => skill.id));
  for (const personId of [leo, ava]) {
    await coach.call("x.levels.move", { personId, levelId: set.levels[0]?.id });
  }
  const startsAt = new Date(Date.now() + HOUR / 2);
  eventId = (
    await gym.admin.call<{ id: string }>("record.create", {
      object: "ticketing.event",
      values: { name: "Grading", startsAt: startsAt.toISOString(), timezone: ZONE },
    })
  ).id;
  ticketTypeId = (
    await gym.admin.call<{ id: string }>("record.create", {
      object: "ticketing.tickettype",
      values: { name: "Grading", event: eventId, price: 0 },
    })
  ).id;
  await gym.admin.call("record.update", {
    object: "ticketing.event",
    id: eventId,
    values: { status: "on_sale" },
  });
}, 600_000);

describe("a grading day", () => {
  it("is ready the day the last skill is ticked, and only the ready are invited", async () => {
    const saved = await gym.admin.call<{ gradingId: string; invited: number }>(
      "x.levels.setGrading",
      { eventId, setId },
    );
    // This gym invites by hand, as every gym does until it says otherwise.
    expect(saved).toMatchObject({ result: "saved", invited: 0 });
    gradingId = saved.gradingId;
    await coach.call("x.levels.tickSkill", { personId: leo, skillId: skills[0] });
    expect(await onList(leo)).toMatchObject({ ready: false });
    await coach.call("x.levels.tickSkill", { personId: leo, skillId: skills[1] });
    expect(await onList(leo)).toMatchObject({ ready: true, invitation: null });
    // Two presses at once invite once.
    const answers = await Promise.all([
      coach.call<{ invited: { id: string }[] }>("x.levels.invite", { gradingId, personIds: [leo] }),
      gym.staff.call<{ invited: { id: string }[] }>("x.levels.invite", {
        gradingId,
        personIds: [leo],
      }),
    ]);
    expect(answers.flatMap((one) => one.invited)).toHaveLength(1);
  });

  it("is seen by the parent, who may say not this time and still book", async () => {
    expect(await invited(stranger)).toEqual([]);
    const [one] = await invited(parent);
    expect(one).toMatchObject({ personId: leo, booked: false, declined: false });
    const say = (coming: boolean) =>
      parent.call("x.levels.answerInvitation", { invitationId: one?.id, coming });
    expect(await say(false)).toEqual({ result: "saved" });
    expect((await onList(leo))?.invitation).toMatchObject({ declined: true });
    expect(await say(true)).toEqual({ result: "saved" });
    expect(
      await stranger.call("x.levels.answerInvitation", { invitationId: one?.id, coming: false }),
    ).toEqual({ result: "not_found" });
    // Nobody but staff invites, not even through the record.
    const made = { object: "levels.invitation", values: { person: ava, grading: gradingId } };
    expect(await parent.refused("my.create", made)).toBeTruthy();
  });

  it("lets a parent book in the invited child, and the other only once it is open to all", async () => {
    const refusal = await parent.refused("x.ticketing.orderStart", lines(ava));
    expect(refusal).toMatchObject({
      code: "extension_error",
      details: { code: "invalid_input", details: { rule: "needs" } },
    });
    expect(refusal.message).toContain("an invitation");
    await book(leo);
    expect((await invited(parent))[0]).toMatchObject({ booked: true });
    await gym.admin.call("x.levels.setGrading", { eventId, setId, everybody: true });
    await book(ava);
    await gym.admin.call("x.levels.setGrading", { eventId, setId });
  });

  it("passes the child once however many press, and tells the parent what the coach says", async () => {
    const pass = { personId: leo, levelId: orange, outcome: "passed", gradingId };
    const answers = await Promise.all([
      coach.call<{ result: string }>("x.levels.grade", pass),
      gym.staff.call<{ result: string }>("x.levels.grade", pass),
    ]);
    expect(answers.map((one) => one.result).sort()).toEqual(["already", "passed"]);
    expect(await coach.call("x.levels.grade", pass)).toMatchObject({ result: "already" });
    // The coach's own note is theirs until they share it.
    await coach.call("x.levels.grade", { ...pass, note: "Lovely stances" });
    expect((await childOf(parent, leo))?.lastGrading).toMatchObject({ passed: true, note: null });
    await coach.call("x.levels.grade", { ...pass, note: "Lovely stances", share: true });
    const theirs = await childOf(parent, leo);
    expect(theirs?.lastGrading).toMatchObject({ passed: true, note: "Lovely stances" });
    expect(theirs?.level?.name).toBe("Orange belt");
    expect(theirs?.history.map((one) => one.name)).toEqual(["Orange belt", "Yellow belt"]);
    // Each child apart.
    expect(await childOf(parent, ava)).toMatchObject({
      level: { name: "Yellow belt" },
      lastGrading: null,
    });
  });

  it("keeps the level and the result agreed when one passes a child as another says not yet", async () => {
    const said = { personId: ava, levelId: orange, gradingId };
    await Promise.all([
      coach.call("x.levels.grade", { ...said, outcome: "passed" }),
      gym.staff.call("x.levels.grade", { ...said, outcome: "not_yet" }),
    ]);
    const result = (await onList(ava))?.result;
    expect(result).toBeTruthy();
    expect((await childOf(parent, ava))?.level?.name).toBe(
      result?.passed ? "Orange belt" : "Yellow belt",
    );
    await coach.call("x.levels.undoGrade", { resultId: result?.id });
    expect((await childOf(parent, ava))?.level?.name).toBe("Yellow belt");
  });

  it("gives a certificate once the gym turns it on, with the name as it is today", async () => {
    const id = (await childOf(parent, leo))?.level?.standingId;
    const open = (who: Actor) =>
      who.call<{ certificate: Record<string, string> }>("record.certificate", {
        ...certificate,
        id,
      });
    const shut = (who: Actor) => who.refused("record.certificate", { ...certificate, id });
    expect((await shut(parent)).code).toBe("not_found");
    const { sets } = await gym.admin.call<{ sets: { id: string }[] }>("x.levels.sets");
    const set = sets.find((one) => one.id === setId);
    await gym.admin.call("x.levels.save", { ...set, skill: null, certificate: true });
    expect((await open(parent)).certificate).toMatchObject({
      name: "Leo Nair",
      says: "has passed the grading for",
      what: "Orange belt",
    });
    await gym.admin.call("person.update", { id: leo, familyName: "Nair-Lowe" });
    expect((await open(parent)).certificate.name).toBe("Leo Nair-Lowe");
    expect((await shut(stranger)).code).toBe("not_found");
    await gym.admin.call("person.link.end", { id: linked });
    expect((await shut(parent)).code).toBe("not_found");
    expect((await open(gym.staff)).certificate.name).toBe("Leo Nair-Lowe");
    await gym.admin.call("person.link.add", { guardianId: parent.personId, dependantId: leo });
  });

  it("takes a mistake back, level and certificate with it", async () => {
    const result = (await onList(leo))?.result;
    await coach.call("x.levels.undoGrade", { resultId: result?.id });
    expect((await childOf(parent, leo))?.level?.name).toBe("Yellow belt");
    expect((await onList(leo))?.result).toBeNull();
  });
});
