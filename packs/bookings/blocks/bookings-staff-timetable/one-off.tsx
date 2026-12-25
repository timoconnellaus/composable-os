// A class on one date, outside the weekly timetable (stage 154): one more of a class there is, or a
// new one of its own. Its fields stand in the "New class" panel, which asks first whether it is
// every week or one day.
import type { BookingsHooks, StreamsView } from "@composable-os/pack-bookings/client";
import { viewerTimeZone } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export type OneOffHooks = Pick<BookingsHooks, "useAddOneOff" | "useCoaches">;
type StreamClass = StreamsView["streams"][number]["classes"][number];

const NEW = "new";
const NONE = "none";

/** A whole number typed, or null. */
const whole = (typed: string): number | null =>
  /^\d+$/.test(typed.trim()) ? Number(typed.trim()) : null;

export function OneOffForm({
  id,
  bookings,
  add,
  streamId,
  classes,
  rooms,
  today,
  slot,
  onName,
  onDone,
}: {
  /** The form's id, for the button in the panel's footer. */
  id: string;
  bookings: Pick<OneOffHooks, "useCoaches">;
  /** Adds it: the panel's own, so that its button waits too. */
  add: ReturnType<OneOffHooks["useAddOneOff"]>;
  /** The stream a new class is in. */
  streamId: string | null;
  /** The classes there are, to add one more of. */
  classes: StreamClass[];
  rooms: StreamsView["rooms"];
  today: string;
  /** The time pressed on the calendar. */
  slot?: { date: string; starts: string } | undefined;
  onName: (name: string) => void;
  onDone: (message: string) => void;
}) {
  const coaches = bookings.useCoaches();
  const field = useId();
  const [type, setType] = useState(NEW);
  const [name, setName] = useState("");
  const [date, setDate] = useState(slot && slot.date > today ? slot.date : today);
  const [starts, setStarts] = useState(slot?.starts ?? "");
  const [length, setLength] = useState("60");
  const [room, setRoom] = useState(NONE);
  const [capacity, setCapacity] = useState("");
  const [coach, setCoach] = useState(NONE);
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const minutes = whole(length);
  const lasts = minutes !== null && minutes >= 5 && minutes <= 1440;
  const size = whole(capacity);
  const isNew = type === NEW;
  /** One more of a class there is: its usual length, room and size, to change here. */
  const choose = (next: string) => {
    setType(next);
    const klass = classes.find((one) => one.id === next);
    onName(klass?.name ?? name);
    const usual = klass?.times[0];
    if (!usual) return;
    if (usual.length) setLength(String(usual.length));
    if (usual.places !== null) setCapacity(String(usual.places));
    setRoom(usual.roomId ?? NONE);
  };
  const save = async () => {
    // What is missing was said at its field.
    if ((isNew && !name.trim()) || !date || !starts || minutes === null || !lasts || size === null)
      return;
    setProblem(null);
    try {
      await add.mutateAsync({
        ...(isNew
          ? { name: name.trim(), ...(streamId ? { streamId } : {}) }
          : { classTypeId: type }),
        date,
        time: starts,
        length: minutes,
        timeZone: viewerTimeZone(),
        places: size,
        ...(room === NONE ? {} : { roomId: room }),
        ...(coach === NONE ? {} : { staffMemberId: coach }),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      const said = isNew ? name.trim() : classes.find((one) => one.id === type)?.name;
      onDone(t("gym.setup.added", { name: said ?? "Class" }));
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : t("gym.setup.notAdded"));
    }
  };
  return (
    <Form
      id={id}
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {problem ? <FieldError>{problem}</FieldError> : null}
      {classes.length ? (
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor={`${field}-type`}>{t("gym.classes.filterClass")}</FieldLabel>
          <Select value={type} onValueChange={choose}>
            <SelectTrigger id={`${field}-type`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NEW}>{t("gym.setup.newClass")}</SelectItem>
              {classes.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {one.name ?? "No name"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {isNew ? (
        <Field className="grid gap-1.5" need="required" missing="Add a name">
          <FieldLabel htmlFor={`${field}-name`}>Name</FieldLabel>
          <Input
            id={`${field}-name`}
            value={name}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value);
              onName(event.target.value);
            }}
          />
        </Field>
      ) : null}
      <Field className="grid gap-1.5" need="required" missing="Choose the date">
        <FieldLabel htmlFor={`${field}-date`}>Date</FieldLabel>
        <Input
          id={`${field}-date`}
          type="date"
          min={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field className="grid gap-1.5" need="required" missing="Choose when it starts">
          <FieldLabel htmlFor={`${field}-starts`}>Starts</FieldLabel>
          <Input
            id={`${field}-starts`}
            type="time"
            value={starts}
            onChange={(event) => setStarts(event.target.value)}
          />
        </Field>
        <Field
          className="grid gap-1.5"
          need="required"
          missing="Enter how long it runs"
          empty={!length.trim()}
        >
          <FieldLabel htmlFor={`${field}-length`}>Minutes</FieldLabel>
          <Input
            id={`${field}-length`}
            type="number"
            inputMode="numeric"
            min={5}
            max={1440}
            value={length}
            onChange={(event) => setLength(event.target.value)}
          />
          {length.trim() && !lasts ? <FieldError>Enter 5 minutes or more</FieldError> : null}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field className="grid gap-1.5" need="optional">
          <FieldLabel htmlFor={`${field}-room`}>Location</FieldLabel>
          <Select value={room} onValueChange={setRoom}>
            <SelectTrigger id={`${field}-room`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>None</SelectItem>
              {rooms.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {one.name ?? "No name"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          className="grid gap-1.5"
          need="required"
          missing="Enter the class capacity"
          empty={!capacity.trim()}
        >
          <FieldLabel htmlFor={`${field}-capacity`}>Class capacity</FieldLabel>
          <Input
            id={`${field}-capacity`}
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
          />
          {capacity.trim() && size === null ? <FieldError>Enter a whole number</FieldError> : null}
        </Field>
      </div>
      <Field className="grid gap-1.5" need="optional">
        <FieldLabel htmlFor={`${field}-coach`}>{t("gym.bookings.coach")}</FieldLabel>
        <Select value={coach} onValueChange={setCoach}>
          <SelectTrigger id={`${field}-coach`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>None</SelectItem>
            {(coaches.data?.items ?? []).map((one) => (
              <SelectItem key={one.id} value={one.id}>
                {typeof one.values.name === "string" ? one.values.name : "No name"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field className="grid gap-1.5" need="optional">
        <FieldLabel htmlFor={`${field}-notes`}>{t("gym.setup.note")}</FieldLabel>
        <Input
          id={`${field}-notes`}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
    </Form>
  );
}
