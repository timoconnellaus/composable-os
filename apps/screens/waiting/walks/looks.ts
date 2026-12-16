// The colours and icons a class can have (the click-through, set-up-a-class.tsx). No red: red is
// what needs attention.
import {
  ActivityIcon,
  BabyIcon,
  BicepsFlexedIcon,
  BikeIcon,
  DoorOpenIcon,
  DumbbellIcon,
  FlameIcon,
  Flower2Icon,
  FootprintsIcon,
  HeartPulseIcon,
  LeafIcon,
  type LucideIcon,
  MoonIcon,
  MountainIcon,
  MusicIcon,
  PersonStandingIcon,
  SwordsIcon,
  TargetIcon,
  TimerIcon,
  TrophyIcon,
  UsersIcon,
  WavesIcon,
  WeightIcon,
  ZapIcon,
} from "lucide-react";
import type { GymClass, Look } from "./model.ts";

export const COLOURS: Record<string, { name: string; hex: string }> = {
  purple: { name: "Purple", hex: "#7c3aed" },
  indigo: { name: "Indigo", hex: "#4338ca" },
  blue: { name: "Blue", hex: "#2563eb" },
  sky: { name: "Sky blue", hex: "#38bdf8" },
  teal: { name: "Teal", hex: "#0f766e" },
  green: { name: "Green", hex: "#15803d" },
  lime: { name: "Lime", hex: "#a3e635" },
  yellow: { name: "Yellow", hex: "#facc15" },
  orange: { name: "Orange", hex: "#f97316" },
  pink: { name: "Pink", hex: "#db2777" },
  brown: { name: "Brown", hex: "#78502f" },
  grey: { name: "Grey", hex: "#52525b" },
};

export const ICONS: Record<string, { name: string; icon: LucideIcon }> = {
  weight: { name: "Weight", icon: WeightIcon },
  dumbbell: { name: "Dumbbell", icon: DumbbellIcon },
  arm: { name: "Arm", icon: BicepsFlexedIcon },
  person: { name: "Person", icon: PersonStandingIcon },
  flame: { name: "Flame", icon: FlameIcon },
  timer: { name: "Timer", icon: TimerIcon },
  heart: { name: "Heart rate", icon: HeartPulseIcon },
  bike: { name: "Bike", icon: BikeIcon },
  feet: { name: "Footprints", icon: FootprintsIcon },
  waves: { name: "Waves", icon: WavesIcon },
  flower: { name: "Flower", icon: Flower2Icon },
  leaf: { name: "Leaf", icon: LeafIcon },
  moon: { name: "Moon", icon: MoonIcon },
  baby: { name: "Baby", icon: BabyIcon },
  swords: { name: "Swords", icon: SwordsIcon },
  target: { name: "Target", icon: TargetIcon },
  bolt: { name: "Bolt", icon: ZapIcon },
  mountain: { name: "Mountain", icon: MountainIcon },
  music: { name: "Music", icon: MusicIcon },
  people: { name: "People", icon: UsersIcon },
  trophy: { name: "Trophy", icon: TrophyIcon },
  door: { name: "Door", icon: DoorOpenIcon },
  pulse: { name: "Pulse", icon: ActivityIcon },
};

export const hexOf = (look: Look) => COLOURS[look.colour]?.hex ?? "#52525b";
export const iconOf = (look: Look): LucideIcon => ICONS[look.icon]?.icon ?? DumbbellIcon;

/** White or near-black, whichever reads better on a colour. */
export function inkOn(hex: string) {
  const channel = (at: number) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.053 ? "#ffffff" : "#0b0b0b";
}

/** A new class's look until someone picks: a colour no other class has. */
export const firstLook = (classes: GymClass[]): Look => ({
  colour: Object.keys(COLOURS).find((k) => !classes.some((c) => c.colour === k)) ?? "purple",
  icon: "weight",
});
