import { PayStep } from "../../../blocks/native-pay/pay-step.tsx";
import { payInApp } from "./data/pay.ts";

const pay = payInApp();

export default function Preview() {
  return (
    <PayStep
      pay={pay}
      order={{ id: "ord_yoga", minutes: 10 }}
      what={[
        { title: "Yoga", detail: "With Tess Walker" },
        { title: "Thu 5 Mar, 5:00 to 6:00 pm" },
      ]}
      back="Yoga"
      onBack={() => {}}
      onPaid={() => {}}
      onGone={() => {}}
      onPaying={() => {}}
    />
  );
}
