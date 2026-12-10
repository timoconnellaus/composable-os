// The Book a visit sheet's frames: the generated sample data (jobs-schedule-book.ts) with the page
// the design draws it over. That page is Visits to arrange, which waits for texts and mail on a job
// (apps/screens/waiting/jobs/visits-to-arrange.tsx), drawn here in its state with no visit open.
import type { BookVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/book-view.tsx";
import { fixture as behind } from "../../waiting/jobs/visits-to-arrange.fixture.ts";
import {
  VisitsToArrangeView,
  type VisitsToArrangeViewProps,
} from "../../waiting/jobs/visits-to-arrange.tsx";
import { fixture as sheet } from "./jobs-schedule-book.ts";

const page = (phone: boolean) => ({
  pageHeader: null,
  body: (
    <VisitsToArrangeView
      {...(behind.main as VisitsToArrangeViewProps)}
      {...(phone ? behind.mainPhone : behind.noneOpen)}
      noneOpen={!phone}
    />
  ),
});

export const fixture = Object.fromEntries(
  Object.entries(sheet).map(([state, data]) => [
    state,
    { ...data, ...page(state.endsWith("Phone")) },
  ]),
) as Record<keyof typeof sheet, Partial<BookVisitViewProps>>;
