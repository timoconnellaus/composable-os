import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { MyDayScreen } from "../../../packs/jobs/blocks/jobs-native-my-day/my-day.tsx";
import { fakeClient, react } from "../src/fake.ts";

// The crew's day as the screen reads it today (the screen keeps the visits that start today).
const zone = "Australia/Sydney";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
const at = (time: string) => `${today}T${time}:00+11:00`;

const visit = (
  id: string,
  starts: string,
  ends: string,
  state: "booked" | "on_the_way" | "on_site",
  title: string,
  address: string,
) => ({
  id,
  title,
  visitType: "visit",
  starts: at(starts),
  ends: at(ends),
  zone,
  arrivalWindow: null,
  state,
  placeId: `p${id}`,
  lead: true,
  crewNotes: null,
  job: { id: `j${id}`, title, urgent: false, workDone: null },
  site: { id: `s${id}`, name: null, address, street: address, gettingIn: null, hazards: null },
  client: null,
});

const jobs = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
    "x.jobs.myVisits": {
      visits: [
        visit(
          "1",
          "07:30",
          "08:30",
          "booked",
          "Garden tap leaking at the wall",
          "3/41 Wardell Road, Dulwich Hill",
        ),
        visit(
          "2",
          "10:00",
          "11:00",
          "booked",
          "Leak under the bathroom vanity",
          "104 Illawarra Road, Marrickville",
        ),
      ],
      truncated: false,
    },
  }),
);

export default function Preview() {
  return <MyDayScreen jobs={jobs} />;
}
