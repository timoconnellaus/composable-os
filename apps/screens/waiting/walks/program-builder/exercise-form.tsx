// What the library keeps of an exercise: its video and cues, how it is done, what it works and what can be done instead.
import { Button } from "@composable-os/ui/components/button";
import { Label } from "@composable-os/ui/components/label";
import { Picker } from "@composable-os/ui/components/picker";
import { SearchSelect } from "@composable-os/ui/components/search-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Switch } from "@composable-os/ui/components/switch";
import { Textarea } from "@composable-os/ui/components/textarea";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { PlayIcon, UploadIcon, XIcon } from "lucide-react";
import { type ReactNode, useContext, useId, useRef } from "react";
import {
  cueOf,
  type How,
  LibraryContext,
  type LibraryItem,
  type Swap,
  swapsOf,
} from "./library.ts";
import { type ExerciseType, TYPES } from "./model.ts";
import { MOVEMENTS, movementOf } from "./shelf.ts";

const MOVES: LibraryItem["moves"][] = [
  ["Down", "Up"],
  ["Up", "Down"],
  ["Pull", "Return"],
];
const HOWS: How[] = ["Easier", "About the same", "Harder"];
const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const JOINTS = ["Ankles", "Back", "Elbows", "Hips", "Knees", "Neck", "Shoulders", "Wrists"];

export function ExerciseForm({
  item,
  onChange,
}: {
  item: LibraryItem;
  onChange: (change: Partial<LibraryItem>) => void;
}) {
  const { library } = useContext(LibraryContext);
  const movement = movementOf(item);
  const file = useRef<HTMLInputElement>(null);
  const cuesId = useId();
  const sideId = useId();
  const swaps = swapsOf(item);
  const setSwap = (name: string, change: Partial<Swap>) =>
    onChange({ swaps: swaps.map((s) => (s.name === name ? { ...s, ...change } : s)) });
  const others = (of: "areas" | "equipment" | "movements") =>
    [...new Set([...library.flatMap((x) => x[of]), ...item[of]])]
      .sort()
      .map((value) => ({ value, label: value }));
  const counted: readonly ExerciseType[] =
    MOVEMENTS.find((m) => m.id === movement)?.types ?? item.types;
  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-2 items-start gap-x-10 gap-y-6 phone:grid-cols-1">
      <div className="flex flex-col gap-6">
        <Part name="Video">
          <input
            ref={file}
            type="file"
            accept="video/*"
            aria-label="Choose a video"
            className="hidden"
            onChange={(e) => {
              const [chosen] = e.target.files ?? [];
              if (chosen) onChange({ video: URL.createObjectURL(chosen) });
              e.target.value = "";
            }}
          />
          {item.video ? (
            // biome-ignore lint/a11y/useMediaCaption: a coach's own clip, with nothing said in it
            <video src={item.video} controls className="aspect-video w-full rounded-xl bg-muted" />
          ) : (
            <div
              aria-hidden
              className="grid aspect-video place-items-center rounded-xl border border-border bg-muted"
            >
              <span className="grid size-14 place-items-center rounded-full bg-foreground text-background">
                <PlayIcon className="size-6" />
              </span>
            </div>
          )}
          <Button variant="outline" className="self-start" onClick={() => file.current?.click()}>
            <UploadIcon aria-hidden />
            Choose a video
          </Button>
        </Part>
        <div className="flex flex-col gap-2">
          <Label htmlFor={cuesId}>Cues</Label>
          <Textarea
            id={cuesId}
            placeholder="Keep your heels down"
            value={cueOf(item) ?? ""}
            onChange={(e) => onChange({ cues: e.target.value })}
          />
        </div>
        <Part name="Alternatives">
          {swaps.length > 0 ? (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {swaps.map((swap) => (
                <li key={swap.name} className="flex flex-wrap items-center gap-2 py-2 pr-1 pl-3">
                  <span className="min-w-0 flex-1 font-medium">{swap.name}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${swap.name}`}
                    title="Remove"
                    className="order-1 text-muted-foreground"
                    onClick={() => onChange({ swaps: swaps.filter((s) => s !== swap) })}
                  >
                    <XIcon aria-hidden />
                  </Button>
                  <div className="order-2 flex w-full flex-wrap gap-2 pr-2">
                    <Choice
                      label={`How hard ${swap.name} is`}
                      value={swap.how}
                      options={HOWS.map((h) => ({ value: h, label: h }))}
                      onValue={(how) => setSwap(swap.name, { how: how as How })}
                    />
                    <Choice
                      label={`The joint ${swap.name} is kinder to`}
                      value={swap.kinder ?? "none"}
                      options={[
                        { value: "none", label: "Not kinder to a joint" },
                        ...JOINTS.map((j) => ({ value: j, label: `Kinder to ${j.toLowerCase()}` })),
                      ]}
                      onValue={(j) => setSwap(swap.name, { kinder: j === "none" ? undefined : j })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <SearchSelect
            label="Add an alternative"
            placeholder="Add an alternative"
            value={null}
            options={library
              .filter(
                (x) =>
                  !x.progression && x.name !== item.name && !swaps.some((s) => s.name === x.name),
              )
              .map((x) => ({ value: x.name, label: x.name, detail: x.equipment.join(", ") }))}
            onValueChange={(name) =>
              name && onChange({ swaps: [...swaps, { name, how: "About the same" }] })
            }
          />
        </Part>
      </div>
      <div className="flex flex-col gap-6">
        <Part name="Movement type">
          <OneOf
            label="Movement type"
            value={movement}
            options={MOVEMENTS.map(({ id, name }) => ({ value: id, label: name }))}
            onValue={(id) => {
              const next = MOVEMENTS.find((m) => m.id === id);
              const [first, ...rest] = next?.types ?? [];
              if (next && first) onChange({ movement: next.id, types: [first, ...rest] });
            }}
          />
          <p className="text-sm text-muted-foreground">
            Counted by{" "}
            {new Intl.ListFormat("en-AU", { type: "disjunction" }).format([
              ...(movement === "machine" ? ["calories"] : []),
              ...counted.map((t) => TYPES[t].name.toLowerCase()),
            ])}
          </p>
        </Part>
        {movement === "spot" ? (
          <Part name="Moves">
            <OneOf
              label="Moves"
              value={item.moves.join(", ")}
              options={MOVES.map((m) => ({ value: m.join(", "), label: m.join(", ") }))}
              onValue={(v) => {
                const moves = MOVES.find((m) => m.join(", ") === v);
                if (moves) onChange({ moves });
              }}
            />
          </Part>
        ) : null}
        <div className="flex min-h-9 items-center gap-3">
          <Switch
            id={sideId}
            checked={item.perSide ?? false}
            onCheckedChange={(perSide) => onChange({ perSide })}
          />
          <Label htmlFor={sideId}>Done on each side</Label>
        </div>
        <Part name="Difficulty">
          <OneOf
            label="Difficulty"
            value={item.difficulty ?? ""}
            options={DIFFICULTIES.map((d) => ({ value: d, label: d }))}
            onValue={(difficulty) => onChange({ difficulty })}
          />
        </Part>
        {(
          [
            ["areas", "Body areas"],
            ["equipment", "Equipment"],
            ["movements", "Movement patterns"],
          ] as const
        ).map(([of, name]) => (
          <Part key={of} name={name}>
            <Picker
              label={name}
              options={others(of)}
              value={item[of]}
              onValueChange={(value) => onChange({ [of]: value })}
            />
          </Part>
        ))}
      </div>
    </div>
  );
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section aria-label={name} className="flex flex-col gap-2">
      <h2 className="text-sm leading-none font-medium">{name}</h2>
      {children}
    </section>
  );
}

interface Options {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onValue: (value: string) => void;
}

/** One of a few, all showing. */
function OneOf({ label, value, options, onValue }: Options) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={1}
      aria-label={label}
      className="flex-wrap"
      value={value}
      // Pressing the one that is on leaves it on.
      onValueChange={(v) => v && onValue(v)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value}>
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function Choice({ label, value, options, onValue }: Options) {
  return (
    <Select value={value} onValueChange={onValue}>
      <SelectTrigger size="sm" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
