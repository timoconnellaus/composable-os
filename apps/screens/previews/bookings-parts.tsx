import { AdultStep } from "../../../packs/bookings/blocks/bookings-parts/adult-step.tsx";
import { WebsiteBookingsDesktop } from "../../../packs/bookings/blocks/bookings-parts/website-bookings-desktop.tsx";
import { WebsiteTimetableDesktop } from "../../../packs/bookings/blocks/bookings-parts/website-timetable-desktop.tsx";
import { toTick, whoStays } from "./data/adults.ts";

export const width = 1024;

export default function Preview() {
  return (
    <div className="flex flex-col gap-10">
      <WebsiteTimetableDesktop
        summary="This week's classes"
        day="Today"
        title="6:30 pm · Lift & Build"
        label="Book"
        count={4}
      />
      <WebsiteBookingsDesktop
        summary="What you have booked"
        day="Today"
        title="5:30 pm · Handstands"
        label="Cancel booking"
        count={2}
      />
      <AdultStep asked={whoStays} onAnswer={() => {}} onCancel={() => {}} />
      <AdultStep asked={toTick} onAnswer={() => {}} onCancel={() => {}} />
    </div>
  );
}
