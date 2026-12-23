import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { crewTabs } from "../../../packs/jobs/blocks/jobs-native-crew-app/crew-app.tsx";
import { fakeClient, react } from "../src/fake.ts";

// The crew's app as it opens for someone signed in: My day, with made-up visits.
const zone = "Australia/Sydney";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
const at = (time: string) => `${today}T${time}:00+11:00`;

const visit = (
  id: string,
  starts: string,
  ends: string,
  state: "booked" | "on_the_way" | "done",
  title: string,
  address: string,
  who: string,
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
  client: { as: "customer" as const, label: "Customer", name: who, phone: "0491 570 156" },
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
          "done",
          "Two power points in the garage",
          "12 Example Street, Tarrow Bend",
          "Mira Tannock",
        ),
        visit(
          "2",
          "10:00",
          "11:00",
          "on_the_way",
          "Safety check before sale",
          "4 Sample Road, Fig Hollow",
          "Oskar Lind",
        ),
        visit(
          "3",
          "13:00",
          "14:30",
          "booked",
          "Lights out in the stairwell",
          "Unit 4, 88 Placeholder Parade, Tarrow Bend",
          "Pell Quarrie",
        ),
      ],
      truncated: false,
    },
  }),
);

const session = {
  signedIn: async () => true,
  requestCode: async () => true,
  signIn: async () => true,
  signOut: async () => {},
};

export default function Preview() {
  return (
    <AppShell
      session={session}
      onSignedOut={() => {}}
      tabs={crewTabs({ jobs, vanStock: <Text>Van stock</Text>, business: "Kestrel Electrical" })}
    />
  );
}
