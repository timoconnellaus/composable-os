// Parts the shop's staff screens share (stage 185): what was just done with its Undo, finding a
// person, and which location is looked at.
import type { ShopHooks } from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

/** What was just done, and the way back from it. */
export interface Said {
  words: string;
  undo?: () => Promise<void>;
  /** Somewhere to go next. */
  next?: { label: string; go: () => void };
}

export function SaidNote({ said, busy }: { said: Said | null; busy?: boolean }) {
  return (
    <div role="status">
      {said ? (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-md border bg-muted px-3 py-1 text-sm">
          <span className="min-w-0 flex-1 basis-40 py-1.5">{said.words}</span>
          {said.undo ? (
            <Button
              variant="link"
              size="touch"
              className="px-2"
              disabled={busy}
              onClick={() => void said.undo?.()}
            >
              {t("shop.undo")}
            </Button>
          ) : null}
          {said.next ? (
            <Button variant="link" size="touch" className="px-2" onClick={said.next.go}>
              {said.next.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface PickedPerson {
  id: string;
  name: string;
}

/** Finds a person by name; the one picked is shown with a way to change them. */
export function PersonPick({
  shop,
  label,
  person,
  onPick,
}: {
  shop: Pick<ShopHooks, "useFindPeople">;
  label: string;
  person: PickedPerson | null;
  onPick: (person: PickedPerson | null) => void;
}) {
  const [typed, setTyped] = useState("");
  const found = shop.useFindPeople(typed);
  const people = typed.trim().length > 1 ? found.data?.people : undefined;
  if (person) {
    return (
      <div className="flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 py-1">
        <span className="min-w-0">
          <span className="block text-muted-foreground text-xs">{label}</span>
          <span className="block font-medium">{person.name || t("shop.noName")}</span>
        </span>
        <Button variant="link" size="touch" className="px-2" onClick={() => onPick(null)}>
          {t("shop.changePerson")}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <Field>
        <FieldLabel>{label}</FieldLabel>
        <Input
          type="search"
          autoComplete="off"
          className="max-md:h-11"
          placeholder={t("shop.who")}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </Field>
      <div role="status">
        {people && !people.length ? <p className="text-sm">{t("shop.whoNone")}</p> : null}
      </div>
      {people?.length ? (
        <ul className="overflow-hidden rounded-lg border">
          {people.map((one) => (
            <li key={one.id} className="border-t first:border-t-0">
              <ItemButton
                variant="default"
                className="min-h-11 rounded-none"
                onClick={() => onPick({ id: one.id, name: one.name })}
              >
                <ItemContent>
                  <ItemTitle>{one.name || t("shop.noName")}</ItemTitle>
                  {one.email ? <ItemDescription>{one.email}</ItemDescription> : null}
                </ItemContent>
              </ItemButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The open locations, the main one first, once they are known. */
export function useLocations(shop: Pick<ShopHooks, "useLocationList">) {
  const { data, isPending } = shop.useLocationList();
  const open = (data?.items ?? []).filter((place) => place.state === "open");
  return {
    ready: !isPending,
    places: [...open].sort((a, b) => Number(b.main) - Number(a.main)),
  };
}

/** Which location is looked at, where there are several; `every` offers them all together. */
export function LocationPick({
  places,
  value,
  every = false,
  onPick,
}: {
  places: { id: string; name: string }[];
  value: string | null;
  every?: boolean;
  onPick: (id: string | null) => void;
}) {
  if (places.length < 2) return null;
  return (
    <Select
      value={value ?? ""}
      onValueChange={(id) => onPick(id || null)}
      {...(every ? { none: t("shop.everyLocation") } : {})}
    >
      <SelectTrigger size="touch" aria-label={t("shop.location")} className="min-w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {places.map((place) => (
          <SelectItem key={place.id} value={place.id}>
            {place.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
