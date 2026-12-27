import { useBring } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { View } from "react-native";
import { Hero } from "../../../blocks/native-base/hero.tsx";
import { PinDots } from "../../../blocks/native-base/pin-dots.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import picture from "../../../packs/bookings/blocks/bookings-native-parts/assets/bee9d0edb11b05b0.png";
import { CheckInCode } from "../../../packs/bookings/blocks/bookings-native-parts/check-in-code.tsx";
import { WhatToBring } from "../../../packs/bookings/blocks/bookings-native-parts/what-to-bring.tsx";
import { bringHooks } from "./data/bring.ts";

const bookings = bringHooks();

/** A stand-in for the app's QR drawing: a fixed pattern, so the picture is the same every time. */
function SampleCode({ size }: { value: string; size: number }) {
  const cells = 21;
  const cell = size / cells;
  return (
    <View style={{ width: size, height: size, flexDirection: "row", flexWrap: "wrap" }}>
      {Array.from({ length: cells * cells }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed grid, never reordered
          key={i}
          style={{
            width: cell,
            height: cell,
            backgroundColor: ((i * 2654435761) >>> 0) % 7 < 3 ? "#111111" : "#ffffff",
          }}
        />
      ))}
    </View>
  );
}

export default function Preview() {
  const bring = useBring({ useState }, bookings, { classId: "cls_reformer" });
  return (
    <View style={{ gap: 16, padding: 16, alignItems: "center" }}>
      <View style={{ alignSelf: "stretch", gap: 16 }}>
        <Hero kicker="Next" title="Handstands" line="Today 5:30 pm · Kai Mercer" />
        <Hero
          image="picture"
          picture={{ uri: picture }}
          kicker="Next"
          title="Handstands"
          line="Today 5:30 pm · Kai Mercer"
        />
      </View>
      <CheckInCode Qr={SampleCode} value="482915" code="482 915" next="New code in 18 seconds" />
      <Text size="title" weight="semibold">
        Enter your PIN
      </Text>
      <PinDots entered="2" />
      <View style={{ alignSelf: "stretch", gap: 16 }}>
        <WhatToBring bring={bring} />
      </View>
    </View>
  );
}
