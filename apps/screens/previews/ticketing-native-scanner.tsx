import {
  createTicketingHooks,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "@composable-os/pack-ticketing/client";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  type CodeScanner,
  DoorScannerScreen,
} from "../../../packs/ticketing/blocks/ticketing-native-scanner/door-scanner-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { doorScans } from "./data/ticketing.ts";

const codes = [
  "TK7QM2XR94PA",
  "TK3HWN8D21LC",
  "TK9BFE4K67TS",
  "TK4NAM3L55QZ",
  "TK2USE8D19RB",
  "TK6VOI4D83XW",
  "TK0UNK9N77JD",
];

type CheckIn = TicketingOperations["x.ticketing.checkIn"]["output"];

/** A scan like the one before it, for another ticket. */
const like = (
  scan: CheckIn,
  id: string,
  change: Partial<CheckIn> & { holder?: string | null; state?: string },
): CheckIn => {
  const { holder, state, ...rest } = change;
  const ticket = scan.ticket && {
    ...scan.ticket,
    id,
    ...(holder !== undefined ? { holder: { id: `p_${id}`, name: holder } } : {}),
    ...(state ? { state } : {}),
  };
  return { ...scan, ticket, ...rest };
};

const owing = doorScans[2] as CheckIn;

/** After the three in the picture, the e2e scans on: a ticket with no name, then three refusals. */
const scans: CheckIn[] = [
  ...doorScans,
  like(owing, "tk_4", {
    holder: null,
    message: "Valid. Let them in. A balance is owing.",
    balanceOwing: owing.balanceOwing && { ...owing.balanceOwing, amount: 4500 },
  }),
  like(owing, "tk_5", {
    result: "already_used",
    accepted: false,
    message: "Already checked in at 09:02 by Sam Rivera.",
    holder: "Alex Moreno",
    balanceOwing: null,
  }),
  like(owing, "tk_6", {
    result: "void",
    accepted: false,
    message: "This ticket was cancelled or refunded. It is not valid.",
    holder: "Alex Moreno",
    state: "void",
    balanceOwing: null,
  }),
  {
    result: "unknown",
    accepted: false,
    message: "No ticket has this code. Check it was scanned whole, or look the buyer up.",
    ticket: null,
    balanceOwing: null,
  },
];

const ticketing = createTicketingHooks(
  react,
  fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, {
    "x.ticketing.checkIn": ({ code }) => scans[Math.max(0, codes.indexOf(code ?? ""))] as CheckIn,
  }),
);

/**
 * A stand-in for the app's camera (expo-camera in the client template): a dark viewfinder that
 * "reads" the next code when pressed: the picture shows the door after three scans; the e2e scans
 * on, to a ticket with no name and three refusals.
 */
const Camera: CodeScanner = ({ onCode, paused }) => {
  const [next, setNext] = useState(0);
  return (
    <Pressable
      onPress={() => {
        if (paused) return;
        onCode(codes[next % codes.length] as string);
        setNext((n) => n + 1);
      }}
      style={{
        height: 300,
        borderRadius: 12,
        backgroundColor: "#1f2933",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 180,
          height: 180,
          borderWidth: 3,
          borderColor: "#ffffff",
          borderRadius: 16,
          opacity: paused ? 0.4 : 0.9,
        }}
      />
      <Text style={{ color: "#e5e7eb", marginTop: 16 }}>Point the camera at a ticket</Text>
    </Pressable>
  );
};

export default function Preview() {
  return (
    <DoorScannerScreen ticketing={ticketing} Scanner={Camera} title="Door · Spring Yoga Retreat" />
  );
}

/** Three tickets scanned: the third is let in with a balance owing. */
export const click = [
  "Point the camera",
  "Scan the next",
  "Point the camera",
  "Scan the next",
  "Point the camera",
];
