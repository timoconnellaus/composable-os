// What a Person's family needs from staff (stage 163, ADRs 2230, 2232 and 2233), in their Family
// card: what a parent asked for and staff check, whether a parent or guardian has signed, and a
// birthday that makes them too old for a plan. The host says what there is and what this reader may
// do (`family.get`); nothing a parent wrote reaches anyone else on the staff.
import { formatDay, RELATIONSHIPS, tooOldOptionPrice } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import { formatDate } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { RecordLink } from "./timeline.tsx";

type Family = CoreOutput<"family.get">;
type Request = Family["requests"][number];
type TooOld = Family["tooOld"][number];

const CHANGES = ["family.", "person.", "subscription.", "ages."];
const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** How many things the card has to say, for the page that decides whether to show it. */
export function familyCount(family: Family | undefined): number {
  if (!family) return 0;
  const { requests, signing, tooOld } = family;
  return requests.length + tooOld.length + (signing.state === "none" ? 0 : 1);
}

export function FamilyChecks({
  personId,
  personName,
  readOnly,
}: {
  personId: string;
  personName: string;
  readOnly: boolean;
}) {
  const family = useOp("family.get", { personId });
  if (family.error) return <FieldError>{errorMessage(family.error)}</FieldError>;
  if (!family.data || !familyCount(family.data)) return null;
  const { requests, signing, tooOld, may } = family.data;
  const waiting = requests.filter((r) => r.state === "waiting");
  const notes = requests.filter((r) => r.state !== "waiting" && r.note);
  return (
    <div className="grid gap-3 text-sm">
      {waiting.map((r) => (
        <Asked key={r.id} request={r} personId={personId} readOnly={readOnly} />
      ))}
      {signing.state === "none" ? null : (
        <Signing
          personId={personId}
          name={first(personName)}
          signing={signing}
          mayAsk={may.link && !readOnly}
        />
      )}
      {tooOld.map((t) => (
        <Birthday key={t.id} step={t} mayChoose={may.plans && !readOnly} />
      ))}
      {notes.map((r) => (
        <div key={r.id} className="grid gap-0.5">
          <span className="text-muted-foreground">{`From ${r.guardian.name}, for staff`}</span>
          <p className="whitespace-pre-line">{r.note}</p>
        </div>
      ))}
    </div>
  );
}

function Box({ children }: { children: ReactNode }) {
  return <div className="grid gap-2 rounded-md border p-3">{children}</div>;
}

/** What each kind of request asks, in a sentence. */
function askedWords(r: Request): string {
  const child = r.age === null ? r.child.name : `${r.child.name} (${r.age})`;
  if (r.kind === "add") return `asks to add ${child} to their account.`;
  if (r.kind === "remove") return `asks to take ${r.child.name} off their account.`;
  return `asks for ${r.child.name} to sign in with ${r.email ?? "another address"}.`;
}

function Asked({
  request: r,
  personId,
  readOnly,
}: {
  request: Request;
  personId: string;
  readOnly: boolean;
}) {
  const answer = useOpMutation("family.requestAnswer", { invalidates: CHANGES });
  const say = async (input: Omit<CoreInput<"family.requestAnswer">, "id">, words: string) => {
    try {
      await answer.mutateAsync({ id: r.id, ...input });
      toast.success(words);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const parent = first(r.guardian.name);
  const button = (
    label: string,
    input: Omit<CoreInput<"family.requestAnswer">, "id">,
    words: string,
    quiet = false,
  ) => (
    <Button
      key={label}
      size="sm"
      variant={quiet ? "ghost" : "outline"}
      disabled={answer.isPending}
      onClick={() => void say(input, words)}
    >
      {label}
    </Button>
  );
  return (
    <Box>
      <p>
        {r.guardian.id === personId ? (
          r.guardian.name
        ) : (
          <RecordLink object="person" id={r.guardian.id}>
            {r.guardian.name}
          </RecordLink>
        )}{" "}
        {askedWords(r)}
      </p>
      {r.kind === "add" ? (
        r.matches.length ? (
          <p className="text-muted-foreground">
            {"Someone here has that name and birthday: "}
            {r.matches.map((m, i) => (
              <span key={m.id}>
                {i ? ", " : ""}
                <RecordLink object="person" id={m.id}>
                  {m.name}
                </RecordLink>
              </span>
            ))}
            .
          </p>
        ) : (
          <p className="text-muted-foreground">Nobody here has that name and birthday now.</p>
        )
      ) : r.kind === "remove" ? (
        <p className="text-muted-foreground">
          {`${first(r.child.name)} still has a plan. Taking them off doesn't end it.`}
        </p>
      ) : (
        <p className="text-muted-foreground">Someone else here already uses that address.</p>
      )}
      {r.note ? <p className="whitespace-pre-line">{r.note}</p> : null}
      {readOnly ? null : (
        <div className="flex flex-wrap gap-2">
          {r.kind === "add" ? (
            <>
              {r.matches.map((m) =>
                button(
                  r.matches.length > 1 ? `Link this ${m.name}` : `Link ${m.name}`,
                  { do: "link", personId: m.id },
                  `${parent} can now book for ${first(m.name)}`,
                ),
              )}
              {button("Add as someone new", { do: "add" }, `${first(r.child.name)} is added`)}
            </>
          ) : r.kind === "remove" ? (
            button("Take them off", { do: "accept" }, `${first(r.child.name)} is off the account`)
          ) : (
            button("Let them", { do: "accept" }, `${first(r.child.name)} can sign in`)
          )}
          {button("Say no", { do: "refuse" }, `We've told ${parent}`, true)}
        </div>
      )}
    </Box>
  );
}

const HOW = {
  guardian: "in their account",
  link: "by the emailed link",
  paper: "on paper",
} as const;

function Signing({
  personId,
  name,
  signing,
  mayAsk,
}: {
  personId: string;
  name: string;
  signing: Family["signing"];
  mayAsk: boolean;
}) {
  const [open, setOpen] = useState<"email" | "paper" | null>(null);
  if (signing.state === "signed") {
    const who = signing.by
      ? `${signing.by}${signing.relationship ? ` (${signing.relationship.toLowerCase()})` : ""}`
      : "A parent or guardian";
    const how = signing.how ? ` ${HOW[signing.how]}` : "";
    const on = signing.at ? ` on ${formatDate(signing.at)}` : "";
    return <p>{`${who} signed${how}${on}.`}</p>;
  }
  return (
    <Box>
      <p>
        {signing.state === "waiting" && signing.by
          ? `Waiting for ${signing.by} to sign.`
          : signing.state === "waiting"
            ? "Waiting for a parent or guardian to sign."
            : "A parent or guardian hasn't signed yet."}{" "}
        {`${name} can't join or book until it's done.`}
      </p>
      {!mayAsk ? null : open ? (
        <SigningForm personId={personId} name={name} how={open} onClose={() => setOpen(null)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen("email")}>
            {signing.state === "waiting" ? "Email another link" : "Email them a link"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen("paper")}>
            Signed on paper
          </Button>
        </div>
      )}
    </Box>
  );
}

function SigningForm({
  personId,
  name,
  how,
  onClose,
}: {
  personId: string;
  name: string;
  how: "email" | "paper";
  onClose: () => void;
}) {
  const id = useId();
  const ask = useOpMutation("family.askToSign", { invalidates: CHANGES });
  const record = useOpMutation("family.recordSignature", { invalidates: CHANGES });
  const [who, setWho] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("");
  const [signedOn, setSignedOn] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setProblem(null);
    try {
      if (how === "email") {
        await ask.mutateAsync({ personId, name: who.trim(), email: email.trim() });
        toast.success(`${who.trim()} has a link to sign`);
      } else {
        await record.mutateAsync({ personId, signerName: who.trim(), relationship, signedOn });
        toast.success(`${name} can join and book now`);
      }
      onClose();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };
  return (
    <Form
      className="grid gap-2"
      aria-label={how === "email" ? "Email them a link" : "Signed on paper"}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field need="required" missing="Add their name" className="grid gap-1">
        <FieldLabel htmlFor={`${id}-who`}>Parent or guardian</FieldLabel>
        <Input
          id={`${id}-who`}
          value={who}
          maxLength={80}
          onChange={(e) => setWho(e.target.value)}
        />
      </Field>
      {how === "email" ? (
        <Field need="required" missing="Add their email" className="grid gap-1">
          <FieldLabel htmlFor={`${id}-email`}>Their email</FieldLabel>
          <Input
            id={`${id}-email`}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      ) : (
        <>
          <Field
            need="required"
            missing={`Choose what they are to ${name}`}
            empty={!relationship}
            className="grid gap-1"
          >
            <FieldLabel htmlFor={`${id}-rel`}>{`What they are to ${name}`}</FieldLabel>
            <Select value={relationship} onValueChange={setRelationship}>
              <SelectTrigger id={`${id}-rel`} className="w-full">
                <SelectValue placeholder="Choose one" />
              </SelectTrigger>
              <SelectContent>
                {RELATIONSHIPS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field need="required" missing="Add the day they signed" className="grid gap-1">
            <FieldLabel htmlFor={`${id}-on`}>Signed on</FieldLabel>
            <Input
              id={`${id}-on`}
              type="date"
              value={signedOn}
              onChange={(e) => setSignedOn(e.target.value)}
            />
          </Field>
        </>
      )}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={ask.isPending || record.isPending}>
          {how === "email" ? "Send" : "Save"}
        </Button>
      </div>
    </Form>
  );
}

function Birthday({ step, mayChoose }: { step: TooOld; mayChoose: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Box>
      <p>{step.says}</p>
      {!mayChoose ? null : open ? (
        <ChooseNext step={step} onClose={() => setOpen(false)} />
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="justify-self-start"
          onClick={() => setOpen(true)}
        >
          {step.what === "ask" ? "Choose what's next" : "Change this"}
        </Button>
      )}
    </Box>
  );
}

function ChooseNext({ step, onClose }: { step: TooOld; onClose: () => void }) {
  const id = useId();
  const options = useOp("family.tooOldOptions", { id: step.id });
  const answer = useOpMutation("family.tooOldAnswer", { invalidates: CHANGES });
  const [picked, setPicked] = useState("");
  if (options.error) return <FieldError>{errorMessage(options.error)}</FieldError>;
  if (!options.data) return null;
  const { currency } = options.data;
  const choices = [
    ...options.data.options.map((o) => ({
      value: `${o.planId} ${o.priceId ?? ""}`,
      label: `Move to ${o.planTitle}, ${tooOldOptionPrice(o, currency)}`,
    })),
    { value: "end", label: `End ${step.planTitle}` },
    { value: "keep", label: `Keep ${step.planTitle}` },
  ];
  const save = async () => {
    const [planId, priceId] = picked.split(" ");
    try {
      await answer.mutateAsync(
        picked === "end" || picked === "keep"
          ? { id: step.id, what: picked }
          : { id: step.id, what: "move", planId, ...(priceId ? { priceId } : {}) },
      );
      toast.success("Saved");
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <Form
      className="grid gap-2"
      aria-label="Choose what's next"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field
        need="required"
        missing="Choose what happens then"
        empty={!picked}
        className="grid gap-1"
      >
        <FieldLabel htmlFor={id}>{`From ${formatDay(step.happensOn)}`}</FieldLabel>
        <Select value={picked} onValueChange={setPicked}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {choices.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={answer.isPending}>
          Save
        </Button>
      </div>
    </Form>
  );
}
