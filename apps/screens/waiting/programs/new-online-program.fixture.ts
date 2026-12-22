// The sample data of NewOnlineProgramView's frames (design/apps/gym.figcraft#334815, #341153 its
// phone): "Planche from zero", started blank, six weeks in three phases, sold as a course.
import type { NewOnlineProgramViewProps } from "./new-online-program.tsx";

const main = {
  name: "Planche from zero",
  startFrom: "blank",
  sessionsAWeek: 3,
  where: "home",
  startingLevel: "pick",
  phases: [
    { id: "learn", name: "Learn", phase: "1", weeks: [1, 2] },
    { id: "build", name: "Build", phase: "3", weeks: [3, 4, 5] },
    { id: "test", name: "Test", phase: "5", weeks: [6] },
  ],
  soldAs: "A course in Online",
  backHref: "#",
} satisfies NewOnlineProgramViewProps;

export const fixture = {
  /** Frame 334815. */
  main,
  /** Frame 341153. */
  phone: main,
};
