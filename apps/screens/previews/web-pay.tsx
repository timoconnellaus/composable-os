import { PayOrder } from "../../../blocks/web-pay/pay.tsx";
import { creditHooks } from "./data/credit.ts";

export const width = 560;

/** Hannah pays for an $80.00 order: her credit first, the rest on her card. */
export default function Preview() {
  return (
    <PayOrder
      credit={creditHooks}
      order={{ id: "ord_1" }}
      returnUrl="https://www.example.com/order"
      onBack={() => {}}
    />
  );
}
