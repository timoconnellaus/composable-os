import { Certificates } from "../../../packs/rostering/blocks/rostering-certificates/certificates.tsx";
import { certificateHooks } from "./data/certificates.ts";

const rostering = certificateHooks();

export const width = 900;

export default function Preview() {
  return <Certificates rostering={rostering} />;
}
