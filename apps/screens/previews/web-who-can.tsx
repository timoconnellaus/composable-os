import { WhoCanStep } from "../../../blocks/web-who-can/who-can-step.tsx";
import { student, whoHooks } from "./data/who-can.ts";

export const width = 480;

export default function Preview() {
  return <WhoCanStep asked={student} hooks={whoHooks} onGiven={() => {}} onCancel={() => {}} />;
}
