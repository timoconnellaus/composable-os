// A location's own details (stage 168): its name and address, and what its page says to members.
// The same fields when it is added and when it is changed; what a gym seldom fills in sits behind
// its "+" links. Drawn from .kim/mockups/gym/more-than-one-location/index.html, "Add a location".
import type { CoreInput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { TimeZonePicker } from "@composable-os/ui/components/place-inputs";
import { Textarea } from "@composable-os/ui/components/textarea";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { CheckIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "#/lib/query";
import { smallPictureOf } from "#/lib/small-picture";
import type { Location } from "./location-pick";

type Has = NonNullable<CoreInput<"location.create">["has"]>[number];

/** What a location can have, in the words its page says (LOCATION_HAS_WORDS). */
export const HAS: { value: Has; label: string }[] = [
  { value: "step_free", label: "Step-free entrance" },
  { value: "lift", label: "Lift" },
  { value: "accessible_toilet", label: "Accessible toilet" },
  { value: "hearing_loop", label: "Hearing loop" },
  { value: "showers", label: "Showers" },
  { value: "lockers", label: "Lockers" },
  { value: "parking", label: "Parking" },
];

export interface LocationDraft {
  name: string;
  shortName: string;
  address: string;
  phone: string;
  timezone: string;
  mapUrl: string;
  gettingThere: string;
  has: Has[];
  /** A new photo, null to take the one there away, undefined to leave it. */
  photo: string | null | undefined;
}

export const blankLocation = (timezone: string): LocationDraft => ({
  name: "",
  shortName: "",
  address: "",
  phone: "",
  timezone,
  mapUrl: "",
  gettingThere: "",
  has: [],
  photo: undefined,
});

export const draftOfLocation = (l: Location): LocationDraft => ({
  name: l.name,
  shortName: l.shortName ?? "",
  address: l.address ?? "",
  phone: l.phone ?? "",
  timezone: l.timezone,
  mapUrl: l.mapUrl ?? "",
  gettingThere: l.gettingThere ?? "",
  has: l.has,
  photo: undefined,
});

const TEXTS = ["shortName", "address", "phone", "mapUrl", "gettingThere"] as const;

/** The draft for `location.create`: what is empty is left out. */
export function createOf(draft: LocationDraft) {
  return {
    name: draft.name.trim(),
    timezone: draft.timezone,
    ...Object.fromEntries(
      TEXTS.flatMap((key) => (draft[key].trim() ? [[key, draft[key].trim()]] : [])),
    ),
    ...(draft.has.length ? { has: draft.has } : {}),
    ...(draft.photo ? { photo: draft.photo } : {}),
  };
}

/** What the draft changes of `location`, for `location.update`; null when nothing. */
export function changeOfLocation(
  location: Location,
  draft: LocationDraft,
): Omit<CoreInput<"location.update">, "id"> | null {
  const was = draftOfLocation(location);
  const change: Omit<CoreInput<"location.update">, "id"> = {};
  if (draft.name.trim() !== was.name) change.name = draft.name.trim();
  if (draft.timezone !== was.timezone) change.timezone = draft.timezone;
  for (const key of TEXTS) {
    if (draft[key].trim() !== was[key]) change[key] = draft[key].trim() || null;
  }
  if (JSON.stringify([...draft.has].sort()) !== JSON.stringify([...was.has].sort())) {
    change.has = draft.has;
  }
  if (draft.photo !== undefined) change.photo = draft.photo;
  return Object.keys(change).length ? change : null;
}

export function LocationFields({
  value,
  onChange,
  zoneLocked = false,
  hasPhoto = false,
  disabled = false,
}: {
  value: LocationDraft;
  onChange: (change: Partial<LocationDraft>) => void;
  /** The main location's zone is the organisation's. */
  zoneLocked?: boolean;
  hasPhoto?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const [reading, setReading] = useState(false);
  const input = (key: (typeof TEXTS)[number] | "name", extra = {}) => ({
    id: `${id}-${key}`,
    value: value[key],
    disabled,
    className: "max-md:h-11",
    onChange: (e: { target: { value: string } }) => onChange({ [key]: e.target.value }),
    ...extra,
  });
  const photo = value.photo === undefined ? hasPhoto : value.photo !== null;
  async function pick(file: File | undefined) {
    if (!file) return;
    setReading(true);
    try {
      onChange({ photo: await smallPictureOf(file) });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReading(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="grid gap-1.5" need="required" missing="Add its name">
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input {...input("name")} maxLength={120} autoComplete="off" />
        </Field>
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${id}-shortName`}>Short name</FieldLabel>
          <Input {...input("shortName")} maxLength={16} autoComplete="off" />
        </Field>
      </div>
      <Field className="grid gap-1.5" need="optional">
        <FieldLabel htmlFor={`${id}-address`}>Address</FieldLabel>
        <Textarea {...input("address", { className: undefined })} rows={2} maxLength={500} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${id}-phone`}>Phone</FieldLabel>
          <Input {...input("phone")} type="tel" maxLength={40} autoComplete="off" />
        </Field>
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor={`${id}-timezone`}>Time zone</FieldLabel>
          <TimeZonePicker
            id={`${id}-timezone`}
            value={value.timezone}
            disabled={disabled || zoneLocked}
            onValueChange={(zone) => zone && onChange({ timezone: zone })}
          />
        </Field>
      </div>
      <Field className="grid gap-1.5" need="optional" extra="Add a map link">
        <FieldLabel htmlFor={`${id}-mapUrl`}>Map link</FieldLabel>
        <Input {...input("mapUrl")} type="url" maxLength={2000} placeholder="https://" />
      </Field>
      <Field className="grid gap-1.5" need="optional" extra="Add parking and getting there">
        <FieldLabel htmlFor={`${id}-gettingThere`}>Parking and getting there</FieldLabel>
        <Textarea {...input("gettingThere", { className: undefined })} rows={3} maxLength={2000} />
      </Field>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">What it has</span>
        <ToggleGroup
          type="multiple"
          variant="outline"
          spacing={2}
          className="flex-wrap"
          aria-label="What it has"
          disabled={disabled}
          value={value.has}
          onValueChange={(has) => onChange({ has: has as Has[] })}
        >
          {HAS.map((h) => (
            <ToggleGroupItem
              key={h.value}
              value={h.value}
              className="rounded-full px-3.5 max-md:h-11"
            >
              {value.has.includes(h.value) ? <CheckIcon /> : null}
              {h.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Field className="grid gap-1.5" need="optional" extra="Add a photo" empty={!photo}>
        <FieldLabel htmlFor={`${id}-photo`}>Photo</FieldLabel>
        <div className="flex flex-wrap items-center gap-3">
          {value.photo ? (
            <img src={value.photo} alt="" className="h-20 w-32 rounded-md border object-cover" />
          ) : null}
          <Input
            id={`${id}-photo`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="w-full sm:w-72"
            disabled={disabled || reading}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          {photo ? (
            <Button
              type="button"
              variant="ghost"
              className="max-md:h-11"
              disabled={disabled}
              onClick={() => onChange({ photo: null })}
            >
              Remove photo
            </Button>
          ) : null}
        </div>
      </Field>
    </div>
  );
}
