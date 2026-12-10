import { ToldCard } from "../../../blocks/ui-told-card/told-card.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <ToldCard
        who="Sam Example"
        how="Plumber · on his phone"
        words="Fri 11 Dec: you are on from 7:30 to 11:30 am at the warehouse."
      />
      <ToldCard told={false} who="Alex Example" how="Office · by email" />
    </div>
  );
}
