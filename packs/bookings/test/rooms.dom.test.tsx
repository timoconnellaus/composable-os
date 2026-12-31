// @vitest-environment happy-dom
// Rooms as a person presses them (stage 158): a member on the phone and on the website, the desk's
// day, and staff setting one up. What matters: the price of a second person is seen before the
// press; how many it fits is said; a time someone else just took says so; a child's age is told
// before anything is booked; too late to change says they can still come; and blocking a time says
// who is in the way before anybody is cancelled. The answers are the previews' made-up gym.
import type { CalendarEntry } from "@composable-os/client";
import { describe, expect, it, vi } from "vitest";
import {
  myRooms,
  roomAnswers,
  roomCheck,
  roomDay,
  roomHooks,
  roomTimes,
} from "../../../apps/screens/previews/data/rooms.ts";
import { type Answers, at, dayAfter, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { roomOpener } from "../blocks/bookings-native-rooms/calendar-opener.tsx";
import { RoomsScreen } from "../blocks/bookings-native-rooms/rooms-part.tsx";
import { RoomDay } from "../blocks/bookings-room-day/room-day.tsx";
import { RoomSetup } from "../blocks/bookings-room-setup/setup.tsx";
import { Rooms } from "../blocks/bookings-rooms/rooms.tsx";
import type { BookingsOperations } from "../client/index.ts";
import { page, says, saysNo, signsFirst } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type Given = Answers<BookingsOperations>;
type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];
type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];

const { draw, find, press, type } = page(new Date(`${NOW}Z`));

const phone = (answers: Given = {}) =>
  draw(<RoomsScreen bookings={roomHooks(answers)} context={{ from: "Book" }} />);
const web = (answers: Given = {}) => draw(<Rooms bookings={roomHooks(answers)} />);

/** The answer the made-up gym gives, for a test that changes only part of it. */
const booked = (input: In<"x.bookings.bookRoom">) =>
  (roomAnswers["x.bookings.bookRoom"] as (of: typeof input) => never)(input);

const entryOf = (id: string): CalendarEntry => {
  const one = myRooms.find((m) => m.id === id);
  if (!one) throw new Error(`the made-up gym has no ${id}`);
  return {
    kind: "bookings.roombooking",
    label: "Room",
    id,
    title: one.room ?? "",
    startsAt: one.startsAt,
    endsAt: one.endsAt,
    timeZone: one.timeZone,
    place: null,
    who: null,
    person: { id: "per_priya", self: true, name: null },
    state: "booked",
    section: null,
  };
};
const phoneOne = (id: string, answers: Given = {}, done: (said: string) => void = () => {}) =>
  draw(
    roomOpener(roomHooks(answers))["bookings.roombooking"]?.({
      id,
      entry: entryOf(id),
      back: "Calendar",
      onBack: () => {},
      done: ({ message }) => done(message),
      say: () => {},
      refresh: () => {},
    }),
  );
const webOne = async (id: string, answers: Given = {}) => {
  await web(answers);
  await press(id === "rbk_late" ? "Squash court" : "Fri");
};

// The phone's and the website's are one run, so what a member is told is held to be the same.
describe.each([
  ["on the phone", phone, phoneOne, "Increase How many people?"],
  ["on the website", web, webOne, "One more"],
])("a member's rooms %s", (_where, open, openOne, more) => {
  it("says what they need first on the room's page, before a time is picked", async () => {
    await open({
      "x.bookings.rooms": {
        currency: "AUD",
        timeZone: "UTC",
        rooms: roomAnswersRooms().map((r) => ({
          ...r,
          needs: {
            words: "Needs Barbell Basics",
            met: false,
            message: "Sauna needs Barbell Basics first. Book Reformer Intro to get it.",
            from: [],
          },
        })),
      },
    });
    await press("SaunaYours");
    says("Sauna needs Barbell Basics first. Book Reformer Intro to get it.");
  });

  it("sees what a second person adds and what it fits before pressing, then books with Undo", async () => {
    const sent: In<"x.bookings.bookRoom">[] = [];
    const undone: In<"x.bookings.cancelRoom">[] = [];
    await open({
      "x.bookings.rooms": {
        currency: "AUD",
        timeZone: "UTC",
        rooms: roomAnswersRooms().map((r) => ({ ...r, most: 2 })),
      },
      "x.bookings.bookRoom": (input) => {
        sent.push(input);
        return booked(input);
      },
      "x.bookings.cancelRoom": (input) => {
        undone.push(input);
        return { result: "cancelled", roomBookingId: input.roomBookingId, message: "Cancelled." };
      },
    });
    await press("SaunaYours");
    await press("45 min");
    await press(more);
    says("It fits 2.");
    await press("4:00");
    says("$20 more for the second person");
    expect(sent).toEqual([]);
    await press("Check and book");
    says("Free with Unlimited");
    says("You can cancel or move it until");
    await press("Book");
    expect(sent).toEqual([
      expect.objectContaining({
        roomId: "rm_sauna",
        lengthId: "rm_sauna_45",
        startsAt: at("16:00"),
        people: 2,
        holderId: "mem_1",
      }),
    ]);
    says("Booked: Sauna");
    await press("Undo");
    expect(undone).toEqual([{ roomBookingId: "rbk_new" }]);
  });

  it("shows the price on each start when it changes through the day", async () => {
    await open();
    await press("Squash courtYours");
    await press("Tue3");
    says("1:30 pm$45");
    says("2:00 pm$60");
  });

  it("a time someone else just took: says so, and the times are read again", async () => {
    const reads: unknown[] = [];
    await open({
      "x.bookings.roomTimes": (input) => {
        reads.push(input);
        return roomTimes(input);
      },
      "x.bookings.bookRoom": () =>
        ({
          result: "refused",
          reason: "taken",
          message: "Someone just booked that time. Pick another.",
          times: [],
        }) as never,
    });
    await press("Squash courtYours");
    await press("Tue3");
    await press("2:00");
    await press("Check and book");
    const before = reads.length;
    await press("Book");
    says("Someone just booked that time. Pick another.");
    expect(reads.length).toBeGreaterThan(before);
    saysNo("Booked:");
  });

  it("a child the room is not for is told so before anything is booked", async () => {
    const sent: unknown[] = [];
    await open({
      "x.bookings.roomCheck": (input) =>
        input.personId === "per_ava"
          ? ({
              result: "refused",
              reason: "ages",
              message: "This is for ages 16 and over.",
              times: [],
            } as never)
          : roomCheck(input),
      "x.bookings.bookRoom": (input) => {
        sent.push(input);
        return booked(input);
      },
    });
    await press("SaunaYours");
    await press("Ava");
    await press("4:00");
    says("This is for ages 16 and over.");
    await press("Check and book");
    saysNo("Free with Unlimited");
    expect(sent).toEqual([]);
  });

  it("says how they have what the room needs, the child named (stage 179)", async () => {
    const sent: unknown[] = [];
    await open({
      "x.bookings.bookRoom": (input) => {
        sent.push(input);
        return booked(input);
      },
    });
    await press("SaunaYours");
    await press("Ava");
    await press("4:00");
    await press("Check and book");
    says("Has Ava got their towel?");
    says("Shower before you go in");
    await press("Borrow$2.00");
    await press("Book · $2.00");
    expect(sent).toMatchObject([{ gear: [{ item: "gear_towel", way: "borrow" }] }]);
  });

  it("no date of birth held: asked for in place, with nothing booked", async () => {
    await open({
      "x.bookings.bookRoom": () =>
        ({
          result: "refused",
          reason: "birth_date_needed",
          message: "Sauna is for 16 and over. Add your date of birth to carry on.",
          code: "birth_date_needed",
          detail: null,
          times: [],
          ages: {
            personId: "per_priya",
            name: "Priya",
            self: true,
            title: "Sauna",
            words: "16 and over",
            signIn: false,
          },
        }) as never,
    });
    await press("SaunaYours");
    await press("4:00");
    await press("Check and book");
    await press("Book");
    says("Your date of birth");
    saysNo("Booked:");
  });

  it("a parent signs for a child in place, and the booking goes on", async () => {
    const signed: unknown[] = [];
    const sent: In<"x.bookings.bookRoom">[] = [];
    await open({
      "me.family.statement": { statement: "I am Ava's parent or guardian." },
      "me.family.sign": ((input: unknown) => {
        signed.push(input);
        return { state: "signed", by: "Priya Nair" };
      }) as never,
      "x.bookings.bookRoom": (input) => {
        if (!signed.length) throw signsFirst("Ava");
        sent.push(input);
        return booked(input);
      },
    });
    await press("SaunaYours");
    await press("Ava");
    await press("4:00");
    await press("Check and book");
    await press("Book");
    says("I am Ava's parent or guardian.");
    saysNo("Booked:");
    await press("Mother");
    await type("Your full name", "Priya Nair");
    await press("Sign");
    expect(signed).toEqual([
      { personId: "per_ava", typedName: "Priya Nair", relationship: "Mother" },
    ]);
    expect(sent).toEqual([expect.objectContaining({ roomId: "rm_sauna", personId: "per_ava" })]);
    says("Booked: Sauna");
  });

  it("a day they have used up says when they can book again", async () => {
    await open({
      "x.bookings.roomTimes": (input) => {
        const read = roomTimes(input);
        return {
          ...read,
          days: read.days.map((d, i) =>
            i ? d : { ...d, times: d.times.map((x) => ({ ...x, passes: "in_day" as const })) },
          ),
        };
      },
    });
    await press("SaunaYours");
    await press("Mon2");
    says("You've booked the sauna today. You can book again tomorrow.");
  });

  it("one that is too late to change says so, and that they can still come", async () => {
    await openOne("rbk_late");
    says("Too late to cancel or move: it starts at 11:00 am. You can still come.");
    expect(find("Cancel booking")).toBeUndefined();
  });

  it("while it is free, asks before it cancels, and moving is offered there", async () => {
    const sent: In<"x.bookings.moveRoom">[] = [];
    await openOne("rbk_1", {
      "x.bookings.moveRoom": (input) => {
        sent.push(input);
        return { result: "refused", reason: "taken", message: "That time has just gone." } as never;
      },
    });
    await press("Cancel booking");
    says("The time is free for someone else straight away.");
    await press("Move it instead");
    await press("Tue3");
    await press("9:00");
    await press("Move booking");
    expect(sent).toEqual([{ roomBookingId: "rbk_1", startsAt: at("09:00", dayAfter(1)) }]);
    says("That time has just gone.");
  });

  it("says whose place goes too before it is cancelled, and before it is moved", async () => {
    const guests = ["Tom", "Nia"];
    const rooms = myRooms.map((m) => (m.id === "rbk_1" ? { ...m, people: 3, guests } : m));
    await openOne("rbk_1", { "x.bookings.myRooms": { currency: "AUD", rooms } });
    await press("Cancel booking");
    says("The time is free for someone else straight away. The places of Tom and Nia go too.");
    await press("Move it instead");
    says("The places of Tom and Nia go too.");
  });

  it("with no room open, says so", async () => {
    await open({ "x.bookings.rooms": { currency: "AUD", timeZone: "UTC", rooms: [] } });
    says("No rooms to book");
  });
});

/** The made-up gym's rooms, as the pack answers them. */
function roomAnswersRooms() {
  return (roomAnswers["x.bookings.rooms"] as BookingsOperations["x.bookings.rooms"]["output"])
    .rooms;
}

describe("the desk's day of rooms", () => {
  const day = (answers: Given = {}) =>
    draw(<RoomDay bookings={roomHooks(answers)} recordId="rm_sauna" />);

  it("shows who has it, with what is to pay, and marks one paid", async () => {
    const sent: In<"x.bookings.roomPaid">[] = [];
    await day({
      "x.bookings.roomPaid": (input) => {
        sent.push(input);
        return { result: "saved", roomBookingId: input.roomBookingId, paidAt: at("09:30") };
      },
    });
    says("3 bookings");
    says("Recovery class");
    await press("June Papadopoulos-Henderson");
    says("Paying by card when she comes.");
    await press("Mark as paid");
    expect(sent).toEqual([{ roomBookingId: "rbk_3", paid: true }]);
  });

  it("one paid by card has no undo, and cancelling says its refund waits", async () => {
    const byCard = roomDay({});
    for (const room of byCard.rooms)
      room.items = room.items.map((i) =>
        i.id === "rbk_3" ? { ...i, owes: null, paid: true, byCard: true } : i,
      );
    await day({
      "x.bookings.roomDay": byCard,
      "x.bookings.roomCancelFor": (input) => ({
        result: "cancelled",
        roomBookingId: input.roomBookingId,
        paid: false,
        refund: true,
      }),
    });
    await press("June Papadopoulos-Henderson");
    says("Paid by card");
    expect(find("Not paid yet")).toBeUndefined();
    await press("Cancel booking");
    says("the money goes back to it once the refund is approved");
    await press("Cancel booking");
    says("Their refund waits for approval");
  });

  it("one being paid for now offers nothing to press", async () => {
    const paying = roomDay({});
    for (const room of paying.rooms)
      room.items = room.items.map((i) =>
        i.id === "rbk_3" ? { ...i, owes: null, paying: true } : i,
      );
    await day({ "x.bookings.roomDay": paying });
    await press("June Papadopoulos-Henderson");
    says("Paying now");
    for (const button of ["Move", "Cancel booking", "Mark as paid"]) {
      expect(find(button), button).toBeUndefined();
    }
  });

  it("says what to hand over with it, and marks that paid (stage 179)", async () => {
    const sent: In<"x.bookings.gearPaid">[] = [];
    await day({
      "x.bookings.gearPaid": (input) => {
        sent.push(input);
        return { result: "saved", due: 2, paid: "at_desk" };
      },
    });
    await press("Priya Nair");
    says("Towel to borrow");
    await press("Gear paid $2");
    expect(sent).toEqual([{ roomBookingId: "rbk_1", paid: true }]);
  });

  it("someone on hold is moved only with a reason, naming the rule that was shown", async () => {
    const sent: In<"x.bookings.roomMoveFor">[] = [];
    await day({
      "x.bookings.roomMoveFor": (input) => {
        sent.push(input);
        return input.anyway
          ? (roomAnswers["x.bookings.roomMoveFor"] as (of: typeof input) => never)(input)
          : {
              result: "refused",
              reason: "on_hold",
              message: "Their bookings are on hold.",
              code: "person_on_hold",
              detail: null,
              times: [],
            };
      },
    });
    await press("June Papadopoulos-Henderson");
    await press("Move");
    await type("Time", "16:00");
    await press("Move");
    says("Their bookings are on hold.");
    await press("Move anyway");
    says("Say why, then go ahead");
    expect(sent).toHaveLength(1);
    await type("Why you're letting them in", "Rehab");
    await press("Move anyway");
    expect(sent.at(-1)?.anyway).toEqual({ rules: ["person_on_hold"], reason: "Rehab" });
    says("Moved");
  });

  it("blocking a time says who is in the way, and cancels nobody until it is pressed again", async () => {
    const sent: In<"x.bookings.roomBlock">[] = [];
    await day({
      "x.bookings.roomBlock": (input) => {
        sent.push(input);
        return (roomAnswers["x.bookings.roomBlock"] as (of: typeof input) => never)(input);
      },
    });
    await press("Block a time");
    await type("What for", "Private party");
    await type("From, time", "17:00");
    await type("To, time", "19:00");
    await press("Block");
    says("June Papadopoulos-Henderson");
    says("1 booking is in the way.");
    expect(sent.every((s) => s.cancel === undefined)).toBe(true);
    await press("Block and cancel 1 booking");
    expect(sent.at(-1)).toMatchObject({
      roomId: "rm_sauna",
      cancel: ["rbk_3"],
      reason: "Private party",
    });
    says("1 booking cancelled.");
  });
});

describe("setting a room up", () => {
  const plans = [
    { id: "pln_unlimited", title: "Unlimited", onSale: true, roomIds: ["rm_sauna"], uses: null },
    { id: "pln_two", title: "Two a week", onSale: true, roomIds: [], uses: null },
  ];
  const setUp = (answers: Given = {}, savePlans = vi.fn(async () => ({}))) =>
    draw(
      <RoomSetup
        bookings={roomHooks(answers)}
        memberships={{
          useRoomPlans: () => ({ data: { plans }, error: null }),
          useRoomPlansSave: () => ({ mutateAsync: savePlans, isPending: false }),
        }}
      />,
    );

  it("saves the room and the plans it is free with, and the phone beside it follows", async () => {
    const saves: In<"x.bookings.roomSave">[] = [];
    const savePlans = vi.fn(async () => ({}));
    await setUp(
      {
        "x.bookings.roomSave": (input) => {
          saves.push(input);
          return {
            result: "saved",
            roomId: input.roomId ?? "rm_new",
            bookable: input.bookable,
            lengthIds: input.lengths.map((l) => l.id ?? "len_new"),
          };
        },
      },
      savePlans,
    );
    says("Gym floor");
    says("Classes only");
    await press("Sauna");
    await type("Name", "Hot room");
    await press("Two a week");
    await press("Save room");
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({
      roomId: "rm_sauna",
      name: "Hot room",
      bookable: true,
      keepFree: 15,
      agesFrom: 16,
    });
    // What it does not change is sent as it was: the cheaper weekday price stays.
    expect(saves[0]?.times).toHaveLength(1);
    expect(savePlans).toHaveBeenCalledWith(
      expect.objectContaining({
        roomId: "rm_sauna",
        plans: [
          { id: "pln_unlimited", uses: null },
          { id: "pln_two", uses: null },
        ],
      }),
    );
  });

  it("says where it is, and saves it, where the business has more than one location", async () => {
    const { rooms, currency } = roomAnswers["x.bookings.roomSetup"] as Out<"x.bookings.roomSetup">;
    const saves: In<"x.bookings.roomSave">[] = [];
    await setUp({
      "x.bookings.roomSetup": {
        currency,
        locations: [
          { id: "loc_main", name: "Kestrel Lane" },
          { id: "loc_road", name: "Harbour Road" },
        ],
        rooms: rooms.map((r) => ({ ...r, location: "loc_road" })),
      },
      "x.bookings.roomSave": (input) => {
        saves.push(input);
        return { result: "saved", roomId: "rm_sauna", bookable: true, lengthIds: ["a", "b"] };
      },
    });
    says("Harbour Road · ");
    await press("Sauna");
    says("Location");
    await press("Save room");
    expect(saves[0]).toMatchObject({ location: "loc_road" });
  });

  it("a level or a skill somebody needs first is picked and saved", async () => {
    const saves: In<"x.bookings.roomSave">[] = [];
    await setUp({
      "x.bookings.roomSave": (input) => {
        saves.push(input);
        return { result: "saved", roomId: "rm_sauna", bookable: true, lengthIds: ["a", "b"] };
      },
    });
    await press("Sauna");
    await press("Needs");
    await press("What it needs");
    await press("Barbell Basics");
    await press("Save room");
    expect(saves[0]?.needs).toMatchObject({
      match: "all",
      items: [{ of: "levels.skill", id: "skl_basics" }],
    });
  });

  it("offers no needs where nothing says what people have", async () => {
    await setUp({ "needs.choices": { lists: [] } });
    await press("Sauna");
    saysNo("What somebody needs first");
  });

  it("with no memberships in the business, has nothing about plans", async () => {
    await draw(<RoomSetup bookings={roomHooks()} />);
    await press("Sauna");
    saysNo("Free with");
    says("Save room");
  });

  it("a room with no name is said beside it, and nothing is saved", async () => {
    const saves: unknown[] = [];
    await setUp({
      "x.bookings.roomSave": (input) => {
        saves.push(input);
        return { result: "saved", roomId: "rm_x", bookable: false, lengthIds: [] };
      },
    });
    await press("Sauna");
    await type("Name", "");
    await press("Save room");
    says("Add a name");
    expect(saves).toEqual([]);
  });
});
