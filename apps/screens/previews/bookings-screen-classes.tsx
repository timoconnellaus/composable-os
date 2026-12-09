import {
  type ClassesData,
  ClassesView,
} from "../../../packs/bookings/blocks/bookings-screen-classes/classes.tsx";
import { at, TIME_ZONE, TODAY } from "../src/fake.ts";
import { useWallUnit, WALL, WallShot } from "./data/signage.tsx";

const cls = (from: string, to: string, title: string, coach: string | null) => ({
  startsAt: at(from),
  endsAt: at(to),
  title,
  classType: title,
  location: null,
  coach,
});

const data: ClassesData = {
  date: TODAY,
  zone: TIME_ZONE,
  loaded: true,
  classes: [
    cls("06:00", "07:00", "Strength", "Sam"),
    cls("07:00", "08:00", "Conditioning", "Alex"),
    cls("09:00", "10:00", "Mobility", "Priya"),
    cls("10:00", "11:00", "Open gym", null),
    cls("12:15", "13:00", "Express", "Alex"),
    cls("17:30", "18:30", "Strength", "Sam"),
    cls("18:30", "19:30", "Conditioning", "Jordan"),
  ],
};

const UNIT = 12;
export const width = 1248;

export default function Preview() {
  useWallUnit(UNIT);
  return (
    <WallShot name="classes">
      <ClassesView {...WALL} data={data} args={{}} />
    </WallShot>
  );
}
