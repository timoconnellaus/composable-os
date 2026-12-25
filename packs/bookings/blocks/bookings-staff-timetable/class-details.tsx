// What members read of a class, beyond its name and times (stage 154): the gym's own labels,
// whether it is joined online and with what link, a note and a wet weather place for one class, and
// whether visitors to the website see it. The same parts stand on a class (its class type, on the
// Classes view) and on one date of it (OneClassPanel, from the week). Written by hand to match the
// mock-ups the owner agreed (.kim/mockups/gym/classes, "type", "week"; ADR 1770).
import type { BookingsHooks, StreamsView } from "@composable-os/pack-bookings/client";
import { classTime, onlineWords } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export type LabelHooks = Pick<BookingsHooks, "useAddLabel">;
type Mode = StreamsView["streams"][number]["classes"][number]["online"];
type Klass = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>["classes"][number];
type Label = { id: string; name: string | null };

const MODES: Mode[] = ["in_person", "also", "only"];

/** The gym's own words on a class: pressed on and off, and a new one added in place. */
export function LabelsField({
  bookings,
  labels,
  value,
  onChange,
}: {
  bookings: LabelHooks;
  /** Every label the gym has. */
  labels: Label[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const add = bookings.useAddLabel();
  const id = useId();
  // Added just now: shown at once, before the list is read again.
  const [added, setAdded] = useState<Label[]>([]);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const all = [...labels, ...added.filter((one) => !labels.some((label) => label.id === one.id))];
  const close = () => {
    setName(null);
    setProblem(null);
    plus.current?.focus();
  };
  const save = async () => {
    const wanted = name?.trim() ?? "";
    if (!wanted) return setProblem(t("gym.setup.labelMissing"));
    const there = all.find((label) => label.name?.toLowerCase() === wanted.toLowerCase());
    if (there) {
      // It is one of theirs already: chosen, not made twice.
      if (!value.includes(there.id)) onChange([...value, there.id]);
      return close();
    }
    setProblem(null);
    try {
      const made = await add.mutateAsync({ object: "bookings.label", values: { name: wanted } });
      setAdded((was) => [...was, { id: made.id, name: wanted }]);
      onChange([...value, made.id]);
      close();
    } catch (error) {
      setProblem(
        error instanceof Error && error.message ? error.message : t("gym.setup.labelNotAdded"),
      );
    }
  };
  return (
    <Field className="grid gap-1.5" need="optional">
      <FieldLabel>{t("gym.classes.labels")}</FieldLabel>
      <div className="flex flex-wrap items-center gap-1">
        {all.length ? (
          <Picker
            label={t("gym.classes.labels")}
            options={all.map((label) => ({ value: label.id, label: label.name ?? "" }))}
            value={value}
            onValueChange={onChange}
          />
        ) : null}
        {name === null ? (
          <Button
            ref={plus}
            type="button"
            variant="ghost"
            size="sm"
            className="text-primary-ink max-md:min-h-11"
            onClick={() => setName("")}
          >
            <PlusIcon />
            {t("gym.setup.label")}
          </Button>
        ) : (
          <span className="flex items-center gap-1">
            <Input
              id={`${id}-new`}
              autoFocus
              className="h-8 w-40 max-md:h-11"
              aria-label={t("gym.setup.labelName")}
              maxLength={40}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                // Not the panel's Enter and Escape: they are the new label's.
                if (event.key === "Enter") {
                  event.preventDefault();
                  void save();
                } else if (event.key === "Escape") {
                  event.stopPropagation();
                  close();
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-md:min-h-11"
              disabled={add.isPending}
              onClick={() => void save()}
            >
              {t("gym.setup.add")}
            </Button>
          </span>
        )}
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </Field>
  );
}

const AS_TYPE = "type";

/** Where a class is taken, and the link of one joined online. */
export function OnlineFields({
  mode,
  link,
  asType,
  onMode,
  onLink,
}: {
  /** Null on one class: as its class type. */
  mode: Mode | null;
  link: string;
  /** On one class: what its class type says. */
  asType?: Mode;
  onMode: (mode: Mode | null) => void;
  onLink: (link: string) => void;
}) {
  const id = useId();
  const comesTo = mode ?? asType ?? "in_person";
  return (
    <>
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor={`${id}-mode`}>{t("gym.setup.where")}</FieldLabel>
        <Select
          value={mode ?? AS_TYPE}
          onValueChange={(next) => onMode(MODES.find((one) => one === next) ?? null)}
        >
          <SelectTrigger id={`${id}-mode`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {asType ? (
              <SelectItem value={AS_TYPE}>
                {t("gym.setup.asUsual", { where: onlineWords(asType) })}
              </SelectItem>
            ) : null}
            {MODES.map((one) => (
              <SelectItem key={one} value={one}>
                {onlineWords(one)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {comesTo === "in_person" ? null : (
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${id}-link`}>{t("gym.setup.link")}</FieldLabel>
          <Input
            id={`${id}-link`}
            type="url"
            inputMode="url"
            autoComplete="off"
            value={link}
            onChange={(event) => onLink(event.target.value)}
          />
          <FieldDescription>
            {t(asType ? "gym.setup.linkOneLine" : "gym.setup.linkLine")}
          </FieldDescription>
        </Field>
      )}
    </>
  );
}

/** Whether visitors to the website see a class; signed-in members always do. */
export function WebsiteField({
  shown,
  onChange,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
}) {
  const id = useId();
  return (
    <Field orientation="horizontal" className="items-start gap-3">
      <Switch id={id} className="mt-0.5" checked={shown} onCheckedChange={onChange} />
      <div className="grid gap-0.5">
        <FieldLabel htmlFor={id}>{t("gym.setup.website")}</FieldLabel>
        <FieldDescription>{t("gym.setup.websiteLine")}</FieldDescription>
      </div>
    </Field>
  );
}

/** One date of a class: what is different about it, for whoever reads the timetable. */
export function OneClassPanel({
  bookings,
  klass,
  onDone,
  onClose,
}: {
  bookings: LabelHooks & Pick<BookingsHooks, "useStreams" | "useChangeClass">;
  klass: Klass;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const read = bookings.useStreams();
  const change = bookings.useChangeClass();
  const id = useId();
  const [labels, setLabels] = useState(klass.labels);
  const [mode, setMode] = useState(klass.online.own);
  const [link, setLink] = useState(klass.online.link ?? "");
  const [notes, setNotes] = useState(klass.notes ?? "");
  const [wet, setWet] = useState(klass.wetPlace ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const name = klass.title ?? klass.classType?.name ?? "Class";
  const type = [
    ...(read.data?.streams.flatMap((stream) => stream.classes) ?? []),
    ...(read.data?.unstreamed ?? []),
  ].find((one) => one.id === klass.classType?.id);
  const save = async () => {
    setProblem(null);
    try {
      await change.mutateAsync({
        object: "bookings.class",
        id: klass.id,
        values: {
          labels,
          online: mode,
          onlineLink: link.trim() || null,
          notes: notes.trim() || null,
          wetPlace: wet.trim() || null,
        },
      });
      onDone(t("gym.setup.saved", { name }));
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : t("gym.setup.notSaved"));
    }
  };
  return (
    <DockPanel
      title={name}
      line={classTime(klass)}
      size="wide"
      onClose={onClose}
      footer={
        <Button type="submit" form={`${id}-form`} disabled={change.isPending || !read.data}>
          {t("gym.setup.save")}
        </Button>
      }
    >
      <Form
        id={`${id}-form`}
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${id}-notes`}>{t("gym.setup.note")}</FieldLabel>
          <Textarea
            id={`${id}-notes`}
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <FieldDescription>{t("gym.setup.noteLine")}</FieldDescription>
        </Field>
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${id}-wet`}>{t("gym.classes.ifWet")}</FieldLabel>
          <Input
            id={`${id}-wet`}
            maxLength={200}
            value={wet}
            onChange={(event) => setWet(event.target.value)}
          />
          <FieldDescription>{t("gym.setup.wetLine")}</FieldDescription>
        </Field>
        {read.error ? (
          <FieldError>{t("gym.setup.notLoaded")}</FieldError>
        ) : read.data ? (
          <>
            <LabelsField
              bookings={bookings}
              // Its class type's are on every date of it: only this date's own are chosen here.
              labels={read.data.labels.filter((label) => !type?.labels.includes(label.id))}
              value={labels}
              onChange={setLabels}
            />
            <OnlineFields
              mode={mode}
              link={link}
              asType={type?.online ?? "in_person"}
              onMode={setMode}
              onLink={setLink}
            />
          </>
        ) : (
          <p aria-busy="true" className="text-sm text-muted-foreground">
            {t("gym.classes.loading")}
          </p>
        )}
      </Form>
    </DockPanel>
  );
}
