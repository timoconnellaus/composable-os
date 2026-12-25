import { OfferPrice } from "../../../blocks/ui-offer-price/offer-price.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-4">
      <OfferPrice usual="$50.00" now="$25.00" per="a week" after="for 3 payments, then $50.00" />
      <OfferPrice usual="$25.00" now="$20.00" after="Members' price" />
    </div>
  );
}
