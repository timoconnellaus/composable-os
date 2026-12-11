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
    "record.get": handstandProgram,
    "record.list": listRead,
    "record.versions": versions,
    "record.version": {
      ...(versions.items[0] as (typeof versions.items)[number]),
      values: handstandProgram.values,
    },
    "access.mine": staffAccess,
  }),
);

export default function Preview() {
  return <ProgramEditor programs={programs} programId={PROGRAM_ID} />;
}
