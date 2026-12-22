import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { ExerciseBank } from "../../../packs/programs/blocks/programs-bank/exercise-bank.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { bankPage, staffAccess } from "./data/programs.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "record.list": bankPage,
    "access.mine": staffAccess,
    // How many programs use each: a sample count, the same few for every exercise.
    "x.programs.bankUsage": (input: unknown) => ({
      usage: ((input as { exerciseIds?: string[] }).exerciseIds ?? []).map((exerciseId, i) => ({
        exerciseId,
        programs: [14, 6, 9, 5, 11, 7, 4, 16][i % 8] ?? 0,
      })),
      capped: false,
    }),
  }),
);

export const width = 1280;

export default function Preview() {
  return <ExerciseBank programs={programs} />;
}

/** The picture shows one exercise open, with its cues, details and easier and harder versions. */
export const click = "Chest-to-wall handstand";
