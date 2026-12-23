// MOCK-UP ONLY (the source of the pictures, not part of the app): the office's Day after a tradie moved their own visit.
import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ScheduleDay } from "../../../packs/jobs/blocks/jobs-schedule/day.tsx";
import { VisitBlock } from "../../../blocks/ui-schedule/schedule.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { answers, jobsAnswers } from "./data/jobs.ts";

const rostering = createRosteringHooks(
  react,
  fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, answers),
);
const jobs = createJobsHooks(react, fakeClient<JobsOperations>(JOBS_HOOKS_CALL, jobsAnswers));

export const width = 1280;

export default function Preview() {
  const [at, setAt] = useState<{ parent: HTMLElement; top: string; height: string } | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const title = [...document.querySelectorAll<HTMLElement>("span")].find(
        (s) => (s.textContent ?? "").includes("31 Balmain Road, Leichhardt") && s.offsetParent !== null && s.children.length === 0,
      );
      const block = title?.parentElement?.parentElement;
      if (!block?.parentElement) return;
      clearInterval(id);
      block.style.display = "none";
      setAt({ parent: block.parentElement, top: block.style.top, height: block.style.height });
    }, 30);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <ScheduleDay rostering={rostering} jobs={jobs} />
      {at &&
        createPortal(
          <VisitBlock
            state="noted"
            className="absolute inset-x-0"
            style={{ top: at.top, height: at.height }}
            title="12:55 pm · 31 Balmain Road, Leichhardt"
            note="Moved by Sam Okafor from 11:45 am"
            line="Gas heater not lighting · Frank Romano"
            fact="12:55 pm–1:55 pm · Gasfitter"
          />,
          at.parent,
        )}
    </>
  );
}
