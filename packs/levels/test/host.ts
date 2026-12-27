// The pack in the SDK's in-memory host, for its tests: a business in Sydney with three people, and
// (where Bookings is on) class types, classes and marks. The screens' tests drive the same tools.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import ext from "../index.ts";

export const PEOPLE = [
  { id: "per_leo", displayName: "Leo Nair" },
  { id: "per_ava", displayName: "Ava Nair" },
  { id: "per_sam", displayName: "Sam Okoro" },
];
export const COACH = { kind: "staff", userId: "usr_coach", name: "Jo" } as const;

type Row = Record<string, unknown> & { id: string };

/** `n` classes of `type` on the days from `first`, each attended by `person`. */
export function attendedBy(person: string, n: number, first: string, type = "ct_juniors") {
  const day = (i: number) => {
    const at = new Date(`${first}T07:00:00.000Z`);
    at.setUTCDate(at.getUTCDate() + i);
    return at.toISOString();
  };
  const key = (i: number) => `${person}_${type}_${first}_${i}`;
  const classes: Row[] = Array.from({ length: n }, (_, i) => ({
    id: `cls_${key(i)}`,
    title: "Juniors",
    startsAt: day(i),
    timezone: "Australia/Sydney",
    classType: type,
  }));
  const bookings: Row[] = classes.map((c, i) => ({
    id: `bkg_${key(i)}`,
    class: c.id,
    person,
    state: "attended",
    classType: type,
  }));
  return { classes, bookings };
}

type Fakes = NonNullable<NonNullable<Parameters<typeof createTestHost>[1]>["operations"]>;

export function hostOf(
  given: {
    classes?: Row[];
    bookings?: Row[];
    withoutBookings?: boolean;
    /** With Ticketing: these events, with these tickets. */
    events?: Row[];
    tickets?: Row[];
    operations?: Fakes;
    people?: typeof PEOPLE;
  } = {},
): TestHost {
  const everyone = given.people ?? PEOPLE;
  const absent = given.withoutBookings === true;
  return createTestHost(ext, {
    parts: [
      ...(absent ? [] : ["classes"]),
      ...(given.events ? ["gradings", ...(absent ? [] : ["gradingClasses"])] : []),
    ],
    records: {
      ...(given.events
        ? { "ticketing.event": given.events, "ticketing.ticket": given.tickets ?? [] }
        : {}),
      ...(absent
        ? {}
        : {
            "bookings.classtype": [
              { id: "ct_juniors", name: "Juniors" },
              { id: "ct_open", name: "Open mat" },
            ],
            "bookings.service": [{ id: "svc_intro", title: "Intro session" }],
            "bookings.class": given.classes ?? [],
            "bookings.booking": given.bookings ?? [],
          }),
    },
    operations: {
      "settings.timezone": () => ({ timezone: "Australia/Sydney" }),
      "record.usedBy": () => ({ usedBy: [] }),
      "person.list": (input) => {
        const filter = input.filter as { op: string; value: string | string[] };
        return {
          items: everyone.filter((p) =>
            filter.op === "in"
              ? filter.value.includes(p.id)
              : p.displayName.toLowerCase().includes(String(filter.value).toLowerCase()),
          ),
        };
      },
      ...given.operations,
    },
  });
}

export const run = <T = Record<string, never>>(host: TestHost, tool: string, input: unknown) =>
  host.runTool<T>(tool, input, { caller: COACH });
