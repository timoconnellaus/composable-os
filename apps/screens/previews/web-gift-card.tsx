import { BuyGiftCard } from "../../../blocks/web-gift-card/gift-card.tsx";
import { creditHooks } from "./data/credit.ts";

export const width = 640;

export const fill = [
  ["Who it's for", "Sam Rivera"],
  ["Their email", "sam.rivera@example.com"],
];

export default function Preview() {
  return (
    <BuyGiftCard
      credit={creditHooks}
      signedIn
      fromName="Hannah Okafor"
      returnUrl="https://www.example.com/gift-cards"
    />
  );
}
