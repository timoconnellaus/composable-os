// The Online slice of the gym product (stage 86 Part J, ADR 1080): courses sold online. Courses,
// bundles and course plans are one place's tabs until stage 84 step 14's catalogue. Enrolments
// and progress are logs: on the course and the person, reached by link and search (U31).
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const onlinePlaces: MenuPlace[] = [
  {
    key: "courses",
    label: "Courses",
    icon: "graduation-cap",
    holds: [{ list: "courses.course" }, { list: "courses.bundle" }, { list: "courses.plan" }],
  },
];

export const online: MenuSlice = {
  key: "online",
  label: "slice.online",
  icon: "monitor-play",
  places: ["courses"],
  settings: { lists: ["courses.theme"] },
};
