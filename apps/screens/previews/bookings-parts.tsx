import { WebsitePage } from "../../../packs/bookings/blocks/bookings-parts/website-page.tsx";

export const width = 1024;

export default function Preview() {
  return (
    <WebsitePage
      content={
        <>
          <h1 className="text-2xl font-semibold">Timetable</h1>
          <p className="text-sm text-muted-foreground">Monday 2 March</p>
        </>
      }
    />
  );
}
