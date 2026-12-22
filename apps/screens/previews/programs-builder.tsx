import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "@composable-os/pack-programs/client";
import { ProgramEditor } from "../../../packs/programs/blocks/programs-builder/program-editor.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { handstandProgram, listRead, PROGRAM_ID, staffAccess, versions } from "./data/programs.ts";

const programs = createProgramsHooks(
  react,
  fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "record.get": handstandProgram,
    "record.list": listRead,
    "record.versions": versions,
    "record.version": {
      ...(versions.items[0] as (typeof versions.items)[number]),
      values: handstandProgram.values,
    },
    "access.mine": staffAccess,
    "x.programs.phaseList": {
      phases: [
        { id: "phs_base", name: "Base", colour: "sky", purpose: null, programs: 1 },
        { id: "phs_build", name: "Build", colour: "emerald", purpose: null, programs: 1 },
      ],
    },
  }),
);

export const width = 1280;

// A class program's builder fills the screen; here it fills a 1280 by 1340 frame (a transform
// holds what is fixed).
export default function Preview() {
  return (
    <div className="-m-6 h-[1340px] w-[1280px] [transform:translateZ(0)]">
      <ProgramEditor programs={programs} programId={PROGRAM_ID} />
    </div>
  );
}
