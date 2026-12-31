// Perks in Settings, Rewards (stage 189): what businesses nearby give the members, who may have each,
// and adding or changing one.
import { Avatar, AvatarFallback, AvatarImage } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingChoice, SettingLine } from "@composable-os/ui/components/setting-sentence";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { MediaPicker } from "#/components/fields/media-picker";
import { PickSome } from "./pick-some";
import { counted, newId, type PartProps, type Perk, withHeld } from "./words";

const MOST = 100;
const MONTHS = [1, 2, 3, 6, 12];
const pictureUrl = (id: string) => `/api/media/${encodeURIComponent(id)}?w=320`;

export function PerkPicture({ perk }: { perk: Pick<Perk, "name" | "picture"> }) {
  return (
    <Avatar className="size-9 shrink-0">
      {perk.picture ? <AvatarImage src={pictureUrl(perk.picture)} alt="" /> : null}
      <AvatarFallback>{perk.name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export function Perks({ now, locked, save, say }: PartProps & { say: (w: string) => string }) {
  const { perks } = now;
  const [open, setOpen] = useState<Perk | "new" | null>(null);
  return (
    <RecordSection
      label="Perks"
      content={
        <>
          {perks.length ? (
            <ul className="w-full divide-y rounded-lg border">
              {perks.map((perk) => (
                <li key={perk.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <PerkPicture perk={perk} />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 justify-start px-1 text-left whitespace-normal"
                    disabled={locked}
                    onClick={() => setOpen(perk)}
                  >
                    <span className="grid min-w-0 gap-0.5">
                      <span className="font-medium break-words">{perk.name}</span>
                      <span className="font-normal break-words text-muted-foreground">
                        {`${perk.words}, ${perk.code ?? "show the app"}`}
                      </span>
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:size-11"
                    disabled={locked}
                    aria-label={`Remove ${perk.name}`}
                    onClick={() =>
                      void save({ perks: perks.filter((p) => p.id !== perk.id) }, { perks })
                    }
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {say(
                "What businesses nearby give your {term:customers}. They see them in Account once you add one.",
              )}
            </p>
          )}
          {perks.length < MOST ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start max-md:h-11"
              disabled={locked}
              onClick={() => setOpen("new")}
            >
              <PlusIcon />
              Add a perk
            </Button>
          ) : null}
          {open ? (
            <PerkSheet
              perk={open === "new" ? null : open}
              now={now}
              locked={locked}
              say={say}
              onClose={() => setOpen(null)}
              onSave={async (perk) => {
                const others = perks.some((p) => p.id === perk.id)
                  ? perks.map((p) => (p.id === perk.id ? perk : p))
                  : [...perks, perk];
                if (await save({ perks: others })) setOpen(null);
              }}
            />
          ) : null}
        </>
      }
    />
  );
}

const EMPTY: Omit<Perk, "id"> = {
  name: "",
  words: "",
  code: null,
  picture: null,
  plans: [],
  locations: [],
  months: 0,
};

function PerkSheet({
  perk,
  now,
  locked,
  say,
  onSave,
  onClose,
}: {
  perk: Perk | null;
  now: PartProps["now"];
  locked: boolean;
  say: (words: string) => string;
  onSave: (perk: Perk) => Promise<void>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState<Omit<Perk, "id">>(perk ?? EMPTY);
  const [picking, setPicking] = useState(false);
  const type = (change: Partial<Perk>) => setTyped((was) => ({ ...was, ...change }));
  const { plans, locations } = now.choices;
  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={perk ? perk.name : "Add a perk"}
      footer={
        <Button type="submit" form="perk" disabled={locked}>
          {perk ? "Save" : "Add"}
        </Button>
      }
    >
      <Form
        id="perk"
        className="grid grid-cols-1 gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onSave({
            ...typed,
            id: perk?.id ?? newId(now.perks, `perk-${now.perks.length + 1}`),
            name: typed.name.trim(),
            words: typed.words.trim(),
            code: typed.code?.trim() || null,
          });
        }}
      >
        <Field need="required" missing="Write who gives it" className="gap-2">
          <FieldLabel htmlFor="perk-name">The business</FieldLabel>
          <Input
            id="perk-name"
            maxLength={60}
            autoComplete="off"
            className="max-md:h-11"
            value={typed.name}
            onChange={(event) => type({ name: event.target.value })}
          />
        </Field>
        <Field need="required" missing="Write what they get" className="gap-2">
          <FieldLabel htmlFor="perk-words">What they get</FieldLabel>
          <Input
            id="perk-words"
            maxLength={120}
            autoComplete="off"
            placeholder="10% off a first visit"
            className="max-md:h-11"
            value={typed.words}
            onChange={(event) => type({ words: event.target.value })}
          />
        </Field>
        <Field need="optional" className="gap-2">
          <FieldLabel htmlFor="perk-code">Code</FieldLabel>
          <Input
            id="perk-code"
            maxLength={40}
            autoComplete="off"
            className="max-md:h-11"
            value={typed.code ?? ""}
            onChange={(event) => type({ code: event.target.value })}
          />
          <p className="text-sm text-muted-foreground">With no code, they show the app.</p>
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <PerkPicture perk={typed} />
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            onClick={() => setPicking(true)}
          >
            {typed.picture ? "Change the picture" : "Add a picture"}
          </Button>
          {typed.picture ? (
            <Button
              type="button"
              variant="ghost"
              className="max-md:h-11"
              onClick={() => type({ picture: null })}
            >
              Remove the picture
            </Button>
          ) : null}
        </div>
        {plans.length ? (
          <PickSome
            label="Only on these plans. Tick none for every plan."
            items={plans.map((p) => ({ key: p.plan, name: p.name }))}
            picked={typed.plans}
            onChange={(picked) => type({ plans: picked })}
          />
        ) : null}
        {locations.length > 1 ? (
          <PickSome
            label="Only at these locations. Tick none for every location."
            items={locations.map((l) => ({ key: l.id, name: l.name }))}
            picked={typed.locations}
            onChange={(picked) => type({ locations: picked })}
          />
        ) : null}
        <SettingLine>
          <span>{say("A {term:customer} has it")}</span>
          <SettingChoice
            aria-label="From when they have it"
            value={String(typed.months)}
            shown={typed.months ? `after ${counted(typed.months, "month")}` : "straight away"}
            onValueChange={(v) => type({ months: Number(v) })}
          >
            <SelectItem value="0">straight away</SelectItem>
            {withHeld(MONTHS, typed.months).map((n) => (
              <SelectItem key={n} value={String(n)}>
                {`after ${counted(n, "month")}`}
              </SelectItem>
            ))}
          </SettingChoice>
        </SettingLine>
      </Form>
      <MediaPicker
        open={picking}
        onOpenChange={setPicking}
        onPick={(media) => {
          type({ picture: media.id });
          setPicking(false);
        }}
      />
    </ItemSheet>
  );
}
