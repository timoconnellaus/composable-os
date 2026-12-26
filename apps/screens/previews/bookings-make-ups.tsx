import { PersonMakeUps } from "../../../packs/bookings/blocks/bookings-make-ups/person-make-ups.tsx";
import { makeUpHooks } from "./data/make-ups.ts";

const bookings = makeUpHooks();

export const width = 720;

export default function Preview() {
  return <PersonMakeUps bookings={bookings} personId="per_priya" />;
}
