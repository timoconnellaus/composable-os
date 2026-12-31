// The Person page's Agreements tab (stage 44 step 2, ADRs 0642 and 0643): each document attached
// anywhere, current or due and why; every acceptance (paper shown as recorded from paper by a
// staff member, never as the member's own); a typed name and a drawn signature opened one at a
// time; a health form's answers behind "Show answers" for staff with agreements:health (each read
// audited by the host); Record paper; Email a copy of a paper form (for a child's, to the parent
// or guardian staff pick, ADR 0648); the minor mark; and Sign at the desk (stage 44 step 6), with a
// desk acceptance shown as its session records it and its marks. The host decides every one of these:
// what the buttons show only follows what agreement.person says the caller may do.
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Switch } from "@composable-os/ui/components/switch";
import { Textarea } from "@composable-os/ui/components/textarea";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { SignAtDesk } from "#/components/agreements/sign-at-desk";
import { formatDate, formatDateTime, localDay } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

const REASONS: Record<string, string> = {
  never: "not agreed yet",
  agree_again: "a new version asks everyone to agree again",
  ask_again: "asked again after its months",
  guardian: "a parent or guardian must agree for them",
  ended: "it ran out",
  witness: "a witness has still to sign",
};

const BY: Record<string, string> = {
  self: "Agreed by themselves",
  guardian: "Agreed by a parent or guardian",
  guest: "Agreed with an order",
  paper: "Recorded from paper",
};

type Acceptance = {
  id: string;
  title: string;
  versionNumber: number;
  by: string;
  how: string;
  channel: string;
  acceptedAt: string;
  counts: boolean;
  agentName: string | null;
  recordedByName: string | null;
  signedOn: string | null;
  kind: string;
  /** From the link emailed to a guest (stage 178). */
  byLink?: boolean;
  /** At the desk (stage 44 step 6): its words and its marks, as the host gives them. */
  desk?: { words: string; marks: { kind: string; by?: string; how?: string }[] } | null;
};

/** A desk acceptance's marks, as words (marks, not alerts: nobody is told). */
export const MARK_WORDS: Record<string, string> = {
  changed_recently: "address changed recently",
  created_that_day: "created that day",
  staff_address: "a staff account's address",
};

/** How an acceptance was made, as every screen says it. Paper is never "their own". */
export function acceptanceLine(a: Acceptance): string {
  // At the desk: exactly what the session records, never "in person" and never paper.
  if (a.channel === "desk" && a.desk) {
    return `${a.by === "guardian" ? `For them by ${a.agentName ?? "a parent or guardian"}. ` : ""}${a.desk.words}, ${formatDateTime(a.acceptedAt)}`;
  }
  if (a.by === "paper") {
    return `Recorded from paper by ${a.recordedByName ?? "staff"} on ${formatDate(a.acceptedAt)}; signed on ${a.signedOn ?? "?"}`;
  }
  if (a.by === "guardian") {
    return `Agreed by ${a.agentName ?? "a parent or guardian"} for them, ${formatDateTime(a.acceptedAt)} (${a.how === "drawn" ? "signed" : "typed name"}, ${a.channel})`;
  }
  if (a.byLink) return `Signed from a link emailed to them, ${formatDateTime(a.acceptedAt)}`;
  return `${BY[a.by] ?? a.by}, ${formatDateTime(a.acceptedAt)} (${a.how === "drawn" ? "signed" : "typed name"}, ${a.channel})`;
}

export function PersonAgreements({
  personId,
  personName,
  readOnly,
}: {
  personId: string;
  personName: string;
  readOnly: boolean;
}) {
  const data = useOp("agreement.person", { personId });
  const [open, setOpen] = useState<string | null>(null);
  const [desk, setDesk] = useState(false);
  const [witnessing, setWitnessing] = useState<{ id: string; title: string } | null>(null);
  const [paper, setPaper] = useState<{ versionId: string; title: string; kind: string } | null>(
    null,
  );
  if (data.isPending) return <Skeleton className="h-32 w-full" />;
  if (data.isError) return <FieldError>{errorMessage(data.error)}</FieldError>;
  const { documents, acceptances, minor, can, healthNote, link } = data.data;
  /** The signature a document counts on, for staff to sign beside. */
  const signedFor = (documentId: string) =>
    acceptances.find((a) => a.counts && a.documentId === documentId);
  return (
    <div className="grid gap-4" data-testid="person-agreements">
      <MinorCard personId={personId} minor={minor} canSet={can.setMinor && !readOnly} />
      {can.signAtDesk && !readOnly && (
        <div className="grid gap-2">
          {desk ? (
            <SignAtDesk personId={personId} />
          ) : (
            <Button variant="outline" className="w-fit" onClick={() => setDesk(true)}>
              Sign at the desk
            </Button>
          )}
        </div>
      )}
      {/* A guest or somebody who comes to watch signs from a link, never a child (ADR 2381). */}
      {can.signAtDesk && !readOnly && !minor.child && !minor.marked && (
        <SigningLink personId={personId} link={link} />
      )}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Documents
            {healthNote && (
              <Badge variant="destructive" data-testid="person-health-note">
                Health note
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length ? (
            <ul className="divide-y" data-testid="agreement-documents">
              {documents.map((doc) => (
                <li key={doc.documentId} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-medium">{doc.title}</span>
                  <span className="text-muted-foreground text-sm">version {doc.versionNumber}</span>
                  {doc.toWitness ? (
                    <Badge variant="outline">Signed, waiting for a witness</Badge>
                  ) : doc.status === "current" ? (
                    <Badge>Agreed</Badge>
                  ) : (
                    <Badge variant="outline">Due: {REASONS[doc.reason ?? "never"]}</Badge>
                  )}
                  {doc.status === "current" && doc.endsOn ? (
                    <span className="text-muted-foreground text-sm">
                      runs out {formatDate(doc.endsOn)}
                    </span>
                  ) : null}
                  {doc.toWitness && can.signAtDesk && !readOnly ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="max-md:h-11"
                      onClick={() => {
                        const signed = signedFor(doc.documentId);
                        if (signed) setWitnessing({ id: signed.id, title: doc.title });
                      }}
                    >
                      Sign as the witness
                    </Button>
                  ) : null}
                  {can.recordPaper && !readOnly && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto"
                      onClick={() =>
                        setPaper({ versionId: doc.versionId, title: doc.title, kind: doc.kind })
                      }
                    >
                      Record paper
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No document is needed anywhere yet.</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {acceptances.length ? (
            <ul className="divide-y" data-testid="agreement-history">
              {acceptances.map((a) => (
                <li key={a.id} className="grid gap-1 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {a.title}, version {a.versionNumber}
                    </span>
                    {a.counts && <Badge variant="secondary">counts now</Badge>}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto"
                      onClick={() => setOpen(a.id)}
                    >
                      Open
                    </Button>
                  </div>
                  <span className="text-muted-foreground text-sm">{acceptanceLine(a)}</span>
                  {a.witness ? (
                    <span className="text-muted-foreground text-sm">
                      Witnessed by {a.witness.name}, {formatDateTime(a.witness.at)}
                    </span>
                  ) : null}
                  {a.desk?.marks.length ? (
                    <div className="flex flex-wrap gap-1" data-testid="desk-marks">
                      {a.desk.marks.map((m) => (
                        <Badge key={m.kind} variant="outline">
                          {MARK_WORDS[m.kind] ?? m.kind}
                          {m.by ? ` (by ${m.by})` : ""}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">Nothing agreed yet.</p>
          )}
        </CardContent>
      </Card>
      {open && (
        <AcceptanceDialog
          id={open}
          personName={personName}
          canReadAnswers={can.readAnswers}
          canEmailCopy={can.recordPaper && !readOnly}
          onClose={() => setOpen(null)}
        />
      )}
      {witnessing && (
        <WitnessDialog
          acceptance={witnessing}
          personName={personName}
          onClose={() => setWitnessing(null)}
        />
      )}
      {paper && (
        <PaperDialog
          personId={personId}
          personName={personName}
          version={paper}
          onClose={() => setPaper(null)}
        />
      )}
    </div>
  );
}

const LINK_STATE = {
  waiting: "They have not signed yet.",
  signed: "They signed from it.",
  ended: "It has run out.",
} as const;

/** Emails somebody a link to sign from before they come, with no account (stage 178, ADR 2381). */
function SigningLink({
  personId,
  link,
}: {
  personId: string;
  link: CoreOutput<"agreement.person">["link"];
}) {
  const send = useOpMutation("agreement.link.send", { invalidates: ["agreement.person"] });
  const to = async (as: "guest" | "watching") => {
    try {
      const { sentTo } = await send.mutateAsync({ personId, as });
      toast.success(`Link emailed to ${sentTo}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="max-md:h-11"
          disabled={send.isPending}
          onClick={() => void to("guest")}
        >
          Email a guest a link to sign
        </Button>
        <Button
          variant="outline"
          className="max-md:h-11"
          disabled={send.isPending}
          onClick={() => void to("watching")}
        >
          Email a link for watching only
        </Button>
      </div>
      {link ? (
        <p className="text-muted-foreground text-sm">
          Link sent {formatDate(link.sentAt)}. {LINK_STATE[link.state]}
        </p>
      ) : null}
    </div>
  );
}

/** Staff sign beside somebody's signature, on their own screen (stage 178, ADR 2380). */
function WitnessDialog({
  acceptance,
  personName,
  onClose,
}: {
  acceptance: { id: string; title: string };
  personName: string;
  onClose: () => void;
}) {
  const id = useId();
  const sign = useOpMutation("agreement.witness", {
    invalidates: ["agreement.person", "x.bookings."],
  });
  const [name, setName] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await sign.mutateAsync({ acceptanceId: acceptance.id, typedName: name });
      toast.success("Signed as the witness");
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <Form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Sign as the witness</DialogTitle>
            <DialogDescription>
              {`Sign only if you saw ${personName} sign ${acceptance.title}, or checked it with them.`}
            </DialogDescription>
          </DialogHeader>
          <Field need="required" missing="Type your name to sign" className="grid gap-1">
            <FieldLabel htmlFor={`${id}-name`}>Your full name</FieldLabel>
            <Input
              id={`${id}-name`}
              autoComplete="name"
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={sign.isPending}>
              Sign as the witness
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function MinorCard({
  personId,
  minor,
  canSet,
}: {
  personId: string;
  minor: {
    marked: boolean;
    dependant: boolean;
    child: boolean;
    markedBy: string | null;
    markedAt: string | null;
  };
  canSet: boolean;
}) {
  const set = useOpMutation("agreement.setMinor", { invalidates: ["agreement.person"] });
  async function toggle(next: boolean) {
    try {
      await set.mutateAsync({ personId, minor: next });
      toast.success(next ? "Marked as a minor" : "No longer marked as a minor");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 pt-6">
        <Switch
          id="minor-mark"
          checked={minor.marked}
          disabled={!canSet || set.isPending}
          onCheckedChange={(v) => void toggle(v)}
        />
        <FieldLabel htmlFor="minor-mark">A minor: a parent or guardian agrees for them</FieldLabel>
        <span className="text-muted-foreground w-full text-sm" data-testid="minor-state">
          {minor.child && minor.dependant
            ? "A child of a family link: only a parent or guardian, or a paper form, counts."
            : minor.marked
              ? `Marked by ${minor.markedBy ?? "staff"} on ${formatDate(minor.markedAt)}. Until a parent or guardian is linked, or paper is recorded, nothing can be bought or booked for them.`
              : minor.child
                ? "A child by their date of birth. Until a parent or guardian is linked, or paper is recorded, nothing can be bought or booked for them."
                : "Treated as an adult."}
        </span>
      </CardContent>
    </Card>
  );
}

/** A drawn signature, from its strokes. */
function SignatureSvg({ strokes }: { strokes: number[][][] }) {
  return (
    <svg
      viewBox="0 0 1000 400"
      className="h-24 w-60 rounded border bg-white"
      role="img"
      aria-label="Signature"
    >
      {strokes.map((stroke, i) => (
        <polyline
          // biome-ignore lint/suspicious/noArrayIndexKey: strokes never reorder.
          key={i}
          points={stroke.map(([x, y]) => `${x},${y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function AcceptanceDialog({
  id,
  personName,
  canReadAnswers,
  canEmailCopy,
  onClose,
}: {
  id: string;
  personName: string;
  canReadAnswers: boolean;
  canEmailCopy: boolean;
  onClose: () => void;
}) {
  const one = useOp("agreement.acceptance.get", { id });
  const [show, setShow] = useState(false);
  const [emailing, setEmailing] = useState(false);
  if (emailing) return <EmailCopyDialog acceptanceId={id} onClose={onClose} />;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {one.data ? `${one.data.title}, version ${one.data.versionNumber}` : "Acceptance"}
          </DialogTitle>
          <DialogDescription>
            {one.data ? acceptanceLine({ ...one.data, agentName: one.data.agentName }) : ""}
          </DialogDescription>
        </DialogHeader>
        {one.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : one.isError ? (
          <FieldError>{errorMessage(one.error)}</FieldError>
        ) : (
          <div className="grid gap-2 text-sm" data-testid="acceptance-detail">
            <p>
              Name {one.data.by === "paper" ? "on the form" : "typed"}:{" "}
              <strong>{one.data.typedName ?? "(erased with the guardian who typed it)"}</strong>
              {one.data.typedName &&
                one.data.typedName.trim().toLowerCase() !== personName.trim().toLowerCase() && (
                  <span className="text-muted-foreground"> (their record says {personName})</span>
                )}
            </p>
            {one.data.signedBy && <p>Signed by: {one.data.signedBy}</p>}
            {one.data.note && <p>Note: {one.data.note}</p>}
            {one.data.signature && <SignatureSvg strokes={one.data.signature.strokes} />}
            {one.data.hasAnswers &&
              (canReadAnswers ? (
                show ? (
                  <Answers acceptanceId={id} />
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() => setShow(true)}
                  >
                    Show answers
                  </Button>
                )
              ) : (
                <p className="text-muted-foreground">
                  Health answers are shown only to staff who may read them.
                </p>
              ))}
          </div>
        )}
        <DialogFooter>
          {one.data?.by === "paper" && !one.data.kept && canEmailCopy && (
            <span className="text-muted-foreground mr-auto self-center text-sm">
              {one.data.copy ? `Copy ${COPY_STATE[one.data.copy.state]}` : ""}
            </span>
          )}
          {one.data?.by === "paper" &&
            !one.data.kept &&
            (!one.data.copy || one.data.copy.state === "cancelled") &&
            canEmailCopy && (
              <Button variant="outline" onClick={() => setEmailing(true)}>
                Email a copy
              </Button>
            )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const COPY_STATE: Record<string, string> = {
  queued: "waiting to be sent",
  sending: "being sent",
  sent: "sent",
  waiting: "waiting for approval",
  failed: "not sent",
  cancelled: "cancelled",
};

/**
 * Email a copy of a paper form (ADRs 0645 and 0648): the host says where it would go, staff
 * confirm it. An adult's goes to their own address; a child's to the parent or guardian staff
 * pick from those linked to the child now, each shown with the address it would go to. The host
 * decides the address and checks it again on send; this only shows it.
 */
function EmailCopyDialog({ acceptanceId, onClose }: { acceptanceId: string; onClose: () => void }) {
  const preview = useOp("agreement.copy.preview", { acceptanceId });
  const send = useOpMutation("agreement.copy.send", {
    invalidates: ["agreement.acceptance.get", "agreement.copy.preview"],
  });
  const [picked, setPicked] = useState<string | null>(null);
  const radioName = useId();
  const guardians = preview.data?.guardians ?? [];
  const chosen = guardians.find((g) => g.personId === picked) ?? null;
  const to = preview.data?.to ?? chosen?.to ?? null;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!to) return;
    try {
      const out = await send.mutateAsync({
        acceptanceId,
        confirmTo: to,
        ...(chosen ? { guardianId: chosen.personId } : {}),
      });
      toast.success(`Copy ${COPY_STATE[out.state] ?? out.state}`);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <Form onSubmit={submit} className="grid gap-3" data-testid="email-copy">
          <DialogHeader>
            <DialogTitle>Email a copy</DialogTitle>
            <DialogDescription>
              The signed PDF goes once, as the business's own email, to the address shown.
            </DialogDescription>
          </DialogHeader>
          {preview.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : preview.isError ? (
            <FieldError>{errorMessage(preview.error)}</FieldError>
          ) : preview.data.state && !preview.data.askAgain ? (
            <p className="text-sm">
              A copy was already asked for: {COPY_STATE[preview.data.state]}.
            </p>
          ) : preview.data.refused === "minor" ? (
            <p className="text-sm">
              This form is for a child, and no parent or guardian linked to them has an email
              address. Download the PDF and give it to their parent or guardian.
            </p>
          ) : preview.data.refused === "no_address" ? (
            <p className="text-sm">This Person has no email address to send the copy to.</p>
          ) : guardians.length ? (
            <fieldset className="grid gap-2">
              {preview.data.askAgain && (
                <p className="text-muted-foreground mb-1 text-sm">
                  The copy asked for before was cancelled before it went: the parent or guardian it
                  was for is no longer linked. It can go to one linked now.
                </p>
              )}
              <legend className="mb-1 text-sm">
                This form is for a child: choose the parent or guardian to send it to.
              </legend>
              <Field need="required" missing="Choose who to send it to">
                <RadioGroup
                  name={radioName}
                  value={picked ?? ""}
                  onValueChange={setPicked}
                  className="grid gap-2"
                >
                  {guardians.map((g) => {
                    const itemId = `${radioName}-${g.personId}`;
                    return (
                      <FieldLabel
                        key={g.personId}
                        htmlFor={itemId}
                        className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary"
                      >
                        <RadioGroupItem id={itemId} value={g.personId} className="mt-0.5" />
                        <span className="grid min-w-0 gap-0.5">
                          <span className="font-medium">{g.name}</span>
                          <span className="text-muted-foreground break-all text-sm">{g.to}</span>
                        </span>
                      </FieldLabel>
                    );
                  })}
                </RadioGroup>
              </Field>
            </fieldset>
          ) : (
            <p className="text-sm">
              It goes to <strong className="break-all">{preview.data.to}</strong>.
            </p>
          )}
          {chosen && (
            <p className="text-sm">
              It goes to {chosen.name}, at <strong className="break-all">{chosen.to}</strong>.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            {(!preview.data?.state || preview.data.askAgain) && !preview.data?.refused && (
              <Button type="submit" disabled={(!to && !guardians.length) || send.isPending}>
                Send the copy
              </Button>
            )}
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function Answers({ acceptanceId }: { acceptanceId: string }) {
  // Each read is audited by the host (who read whose answers), so this asks once, on a click.
  const read = useOp(
    "agreement.answers.get",
    { acceptanceId },
    { staleTime: Number.POSITIVE_INFINITY },
  );
  if (read.isPending) return <Skeleton className="h-16 w-full" />;
  if (read.isError) return <FieldError>{errorMessage(read.error)}</FieldError>;
  return (
    <ul className="grid gap-1" data-testid="health-answers">
      {read.data.enteredByStaff && (
        <li className="text-muted-foreground">Typed in by staff from a paper form.</li>
      )}
      {read.data.answers.map((a) => (
        <li key={a.key}>
          {a.text} <strong>{a.yes ? "Yes" : "No"}</strong>
          {a.note ? `: ${a.note}` : ""}
        </li>
      ))}
    </ul>
  );
}

function PaperDialog({
  personId,
  personName,
  version,
  onClose,
}: {
  personId: string;
  personName: string;
  version: { versionId: string; title: string; kind: string };
  onClose: () => void;
}) {
  const record = useOpMutation("agreement.recordPaper", { invalidates: ["agreement.person"] });
  const [name, setName] = useState(personName);
  const [signedOn, setSignedOn] = useState(() => localDay());
  const [signedBy, setSignedBy] = useState("");
  const [note, setNote] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await record.mutateAsync({
        personId,
        versionId: version.versionId,
        signedOn,
        typedName: name,
        ...(signedBy.trim() ? { signedBy: signedBy.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success("Paper form recorded");
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <Form onSubmit={submit} className="grid gap-3">
          <DialogHeader>
            <DialogTitle>Record a paper form: {version.title}</DialogTitle>
            <DialogDescription>
              It shows as recorded from paper by you, never as their own acceptance.
              {version.kind === "health" &&
                " A paper health form's answers stay on the paper unless typed in elsewhere."}
            </DialogDescription>
          </DialogHeader>
          <Field need="required" missing="Add the name on the form" className="grid gap-1">
            <FieldLabel htmlFor="paper-name">Name on the form</FieldLabel>
            <Input id="paper-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field need="required" missing="Add the date on the form" className="grid gap-1">
            <FieldLabel htmlFor="paper-date">Date on the form</FieldLabel>
            <Input
              id="paper-date"
              type="date"
              value={signedOn}
              onChange={(e) => setSignedOn(e.target.value)}
            />
          </Field>
          <Field need="optional" className="grid gap-1">
            <FieldLabel htmlFor="paper-by">Signed by (for a child)</FieldLabel>
            <Input id="paper-by" value={signedBy} onChange={(e) => setSignedBy(e.target.value)} />
          </Field>
          <Field need="optional" className="grid gap-1">
            <FieldLabel htmlFor="paper-note">Note</FieldLabel>
            <Textarea id="paper-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={record.isPending}>
              Record paper form
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
