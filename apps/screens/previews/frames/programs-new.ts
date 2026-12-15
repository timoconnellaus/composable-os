// The sample data of the new program page's frames (design/apps/gym.figcraft#332969 "New
// program, for one person", #339379 its phone): a coach starts Sam Lee's next program from his
// last one, made a little harder. The page reads the host through its hooks, so the fixture
// answers them with the design's programs; what the page opens with (Sam chosen, his last program
// picked) is its `initial`.
import type { Layout, RecordOut } from "@composable-os/pack-programs/client";
import type { ComponentProps } from "react";
import type {
  NewProgram,
  NewProgramHooks,
} from "../../../../packs/programs/blocks/programs-builder/new-program.tsx";
import { PERSON_LAYOUT } from "./programs-sample-people.ts";

const noop = () => undefined;
const weeksOf = (n: number): Layout => ({ weeks: PERSON_LAYOUT.weeks.slice(0, n) });
const program = (id: string, values: Record<string, unknown>): RecordOut => ({
  object: "x_programs_program",
  id,
  values: { kind: "client", ...values },
});

/** The programs the picker lists: Sam's own, the library's, another person's. */
const PROGRAMS: RecordOut[] = [
  program("p_sam_oct", {
    title: "Sam, October to December",
    person: "per_sam",
    layout: PERSON_LAYOUT,
  }),
  program("p_sam_jul", { title: "Sam, July to September", person: "per_sam", layout: weeksOf(8) }),
  program("p_planche", { title: "Planche from zero", library: true, layout: weeksOf(6) }),
  program("p_strength", {
    title: "Strength foundations",
    kind: "class",
    library: true,
    layout: weeksOf(8),
  }),
  program("p_mark_oct", {
    title: "Mark, October to December",
    person: "per_mark",
    layout: weeksOf(8),
  }),
];

// The hooks answer as react-query does once loaded; only what the page reads is given.
const hooks = {
  usePrograms: () => ({ data: { items: PROGRAMS, nextCursor: null } }),
  useCreateProgram: () => ({ isPending: false, mutateAsync: async () => ({ id: "p_new" }) }),
  usePhases: () => ({ isPending: false, data: { phases: [] } }),
  usePeople: () => ({
    data: { items: [{ id: "per_sam", name: "Sam Lee", email: "sam@example.com" }] },
  }),
  // A coach: one person's program only, so the page asks nothing about a class.
  useProgramAccess: () => ({ draft: false }),
} as unknown as NewProgramHooks;

const person = {
  programs: hooks,
  onOpen: noop,
  onCancel: noop,
  backHref: "#",
  initial: {
    person: { id: "per_sam", name: "Sam Lee" },
    picked: "p_sam_oct",
    rule: "small",
    name: "Sam, January to March",
  },
} satisfies ComponentProps<typeof NewProgram>;

export const fixture = {
  /** Frame 332969. */
  person,
  /** Frame 339379. */
  personPhone: person,
};
