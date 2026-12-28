// The business's choices about photos, an emergency contact and an accident note (stage 178, ADRs
// 2382 and 2383), Settings → Waivers and photos. With no row each is off, as before the stage; the
// gym product turns them on for a new gym (products/gym/setup.ts).
//
// - `photo_questions`: people are asked whether photos of them may be used.
// - `emergency_contact`: "off", "asked" or "needed" (nobody books or buys for themselves without).
// - `accident_note_kind`: the kind of note an accident or a near miss is written as.
// - `agreement_places`: a document may be part of another, or for some locations only.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { PLACES_SETTING } from "../agreements/rules.ts";

export const EMERGENCY = ["off", "asked", "needed"] as const;

export const careSettingsSchema = z.object({
  photos: z.boolean().describe("People are asked whether photos of them may be used"),
  emergency: z
    .enum(EMERGENCY)
    .describe("Whom to call: off, asked, or needed before someone books or buys for themselves"),
  accidentKind: z
    .string()
    .max(64)
    .nullable()
    .describe("The kind of note (note.kinds.list) an accident or a near miss is written as"),
  places: z
    .boolean()
    .describe("A document may be signed with another, or asked at some locations only"),
});
export type CareSettings = z.infer<typeof careSettingsSchema>;

export const CARE_KEYS = {
  photos: "photo_questions",
  emergency: "emergency_contact",
  accidentKind: "accident_note_kind",
  places: PLACES_SETTING,
} as const satisfies Record<keyof CareSettings, string>;

export async function loadCareSettings(db: Kysely<CoreDatabase>): Promise<CareSettings> {
  const rows = await db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where("key", "in", Object.values(CARE_KEYS))
    .execute();
  const read = (key: string) => {
    const row = rows.find((r) => r.key === key);
    return row ? jsonColumnOf(db, row.value) : null;
  };
  const kind = read(CARE_KEYS.accidentKind);
  return {
    photos: read(CARE_KEYS.photos) === true,
    emergency: EMERGENCY.find((v) => v === read(CARE_KEYS.emergency)) ?? "off",
    accidentKind: typeof kind === "string" ? kind : null,
    places: read(CARE_KEYS.places) === true,
  };
}
