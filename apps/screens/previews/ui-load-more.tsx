import { LoadMore } from "../../../blocks/ui-load-more/load-more.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="grid justify-items-start gap-3">
      <LoadMore fetching={false} />
      <LoadMore fetching />
      <LoadMore fetching={false}>Show earlier messages</LoadMore>
    </div>
  );
}
