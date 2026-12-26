// @vitest-environment happy-dom
// A page about each coach as a person presses it (stage 186): the same page on the phone and on the
// website, a one to one with that coach, a coach's own words that wait, and the business's yes
// to them. What may be on a page, and who may read it, is the host's
// (apps/runner/test/bookings-coach-pages.test.ts).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coachHooks, coachPage } from "../../../apps/screens/previews/data/coach-pages.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { CoachWords } from "../blocks/bookings-coach-words/coach-words.tsx";
import { MyCoachPage } from "../blocks/bookings-coach-words/my-coach-page.tsx";
import { CoachList } from "../blocks/bookings-coaches/coaches.tsx";
import {
  CoachesScreen,
  type CoachPages,
  coachesParts,
  useCoachPages,
} from "../blocks/bookings-native-coaches/coaches-part.tsx";
import { type BookingsOperations, teachesLine, weekdaysInWords } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${NOW}Z`) });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function draw(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>),
  );
  await settle();
}
async function press(words: string) {
  const target = [...document.querySelectorAll<HTMLElement>("rn-pressable, button")]
    .filter((node) =>
      `${node.textContent ?? ""} ${node.getAttribute("aria-label") ?? ""}`.includes(words),
    )
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${document.body.textContent}`);
  await act(async () => target.click());
  await settle();
}
const says = (words: string) => expect(document.body.textContent).toContain(words);
const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);

const Rows = ({ count }: { count: number }) => <output aria-label="Rows on Home">{count}</output>;
function Phone({ bookings }: { bookings: ReturnType<typeof coachHooks> }) {
  const pages: CoachPages | null = useCoachPages({ bookings });
  return pages ? (
    <CoachesScreen pages={pages} back="Home" onBack={() => {}} />
  ) : (
    <Rows count={coachesParts(pages).length} />
  );
}
const phone = (answers: Answers<BookingsOperations> = {}) =>
  draw(<Phone bookings={coachHooks(answers)} />);
const web = (answers: Answers<BookingsOperations> = {}) =>
  draw(<CoachList bookings={coachHooks(answers)} />);

describe.each([
  ["on the phone", phone],
  ["on the website", web],
])("a coach's page %s", (_where, open) => {
  it("says what they teach and when, their next classes and their certificates by name", async () => {
    await open();
    says("Kai Mercer");
    await press("Tess Walker");
    says("mostly people new to lifting");
    says("Mon to Fri, 6:00 am");
    says("Sat, 9:00 am");
    says("Next classes");
    says("Working with children check");
  });

  it("books a one to one with that coach picked to begin with", async () => {
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return { result: "refused", reason: "taken", message: "Taken.", startsAt: null } as never;
      },
    });
    await press("Tess Walker");
    await press("Book with Tess");
    await press("See times");
    // Kai's own quarter past nine is not among them.
    saysNo("9:15");
    await press("6:30");
    await press("Book");
    expect(sent[0]?.staffMemberId).toBe("stf_tess");
  });

  it("shows nothing to book with a coach who has no free time, and no heading over nothing", async () => {
    await open({
      "x.bookings.coachPage": {
        page: { ...coachPage, words: null, certificates: [], teaches: [], next: [], oneToOnes: [] },
      },
    });
    await press("Tess Walker");
    saysNo("Book with");
    saysNo("Certificates");
    saysNo("Teaches");
    saysNo("Next classes");
  });

  it("says a page is gone when the coach has left since the list was read", async () => {
    await open({ "x.bookings.coachPage": { page: null } });
    await press("Tess Walker");
    says("This page isn't here any more");
  });
});

it("a business with these pages off has no row on the phone's Home", async () => {
  await phone({ "x.bookings.coaches": { coaches: [] } });
  expect(document.querySelector("output")?.textContent).toBe("0");
});

describe("a coach's own page", () => {
  async function write(words: string) {
    const box = document.querySelector("textarea");
    if (!box) throw new Error("no box to write in");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        box,
        words,
      );
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("says somebody reads new words first, and that they wait once saved", async () => {
    let waiting: string | null = null;
    await draw(
      <MyCoachPage
        bookings={coachHooks({
          "x.bookings.myCoachPage": () => ({
            page: { ...coachPage, waiting, shown: true },
            checked: true,
          }),
          "x.bookings.myCoachPageSave": ({ words }) => {
            waiting = words;
            return { result: "waiting" };
          },
        })}
      />,
    );
    says("reads it before it shows");
    await write("New words.");
    await press("Save");
    expect(waiting).toBe("New words.");
    says("Waiting to be checked.");
    saysNo("It shows on your page now");
  });

  it("without a profile, says who to ask", async () => {
    await draw(
      <MyCoachPage
        bookings={coachHooks({ "x.bookings.myCoachPage": { page: null, checked: true } })}
      />,
    );
    says("You don't have a page yet");
  });
});

describe("the business's yes", () => {
  it("shows what was read, and says so when the words changed meanwhile", async () => {
    const sent: In<"x.bookings.coachWordsCheck">[] = [];
    await draw(
      <CoachWords
        staffMemberId="stf_tess"
        bookings={coachHooks({
          "x.bookings.coachWordsCheck": (input) => {
            sent.push(input);
            return { result: "changed" };
          },
        })}
      />,
    );
    says("New words from Tess Walker");
    await press("Show on their page");
    expect(sent[0]).toMatchObject({ staffMemberId: "stf_tess", show: true });
    expect(sent[0]?.seen).toContain("games from start to finish");
    says("These words have changed. Read them again.");
  });
});

describe("when they teach, in words", () => {
  it.each([
    [[1, 2, 3, 4, 5, 6, 7], "Every day"],
    [[1, 2, 3, 4, 5], "Mon to Fri"],
    [[2, 4], "Tue and Thu"],
    [[1, 3, 5], "Mon, Wed and Fri"],
    [[6], "Sat"],
  ])("%j", (days, words) => expect(weekdaysInWords(days)).toBe(words));

  it("names two times, then says there are more", () => {
    const slots = ["06:00", "09:30", "17:15"].map((time) => ({ weekdays: [1], time }));
    expect(teachesLine({ slots })).toBe("Mon, 6:00 am · Mon, 9:30 am · and more");
  });
});
