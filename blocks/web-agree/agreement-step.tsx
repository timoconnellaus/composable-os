// The inline agreement step (stage 44 step 5), for a block that buys or books: shown when the
// host refused the call with what must be agreed to first (`agreements_due`), before "Pay" or
// "Book" is tried again. Which documents, whose, and which version are the refusal's and
// `me.agreements.due`'s: this shows them in turn and hands back when they are agreed.
//
//   MemberAgreementStep  a signed-in member (or a parent, for a child linked to them): each one is
//                        recorded at once (me.agreements.accept), then the caller tries again.
//   GuestAgreementStep   a visitor without an account: nothing is recorded here; what they give
//                        goes back to the caller for the buying call (`agreements`), and the host
//                        records it with the order. It is kept in memory only, until that call.
import {
  type AgreeInput,
  type AgreementsHooks,
  copyWords,
  dueForRefusal,
  forgetAfter,
  type RefusedDocument,
} from "@composable-os/client";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Agree, GuardianAgrees } from "./agree.tsx";

export function MemberAgreementStep({
  agreements,
  documents,
  continueLabel = "Agree and continue",
  onAgreed,
  onCancel,
}: {
  agreements: Pick<AgreementsHooks, "useDue" | "useAccept">;
  /** The documents the host's refusal named. */
  documents: RefusedDocument[];
  /** The last button's words ("Agree and book", "Agree and pay"). */
  continueLabel?: string;
  /** Everything named is agreed: the caller tries again. `said` is what to tell the person. */
  onAgreed: (said: string | null) => void;
  onCancel: () => void;
}) {
  const due = agreements.useDue();
  const accept = agreements.useAccept();
  const [said, setSaid] = useState<string | null>(null);
  const steps = due.data ? dueForRefusal(due.data.people, documents) : null;
  // Agreed to here: once nothing named is due, the caller tries again, once. When nothing was
  // due to begin with (agreed elsewhere meanwhile), the person says when: never a loop of calls.
  const agreedHere = useRef(false);
  const done = useRef(false);
  useEffect(() => {
    if (steps && steps.length === 0 && agreedHere.current && !done.current) {
      done.current = true;
      onAgreed(said);
    }
  });
  if (due.isPending) return <PageSkeleton inPage shape="form" label="what to agree to" />;
  if (due.error || !steps) {
    return (
      <div className="grid gap-2">
        <FieldError>We could not load what to agree to. Try again soon.</FieldError>
        <Button type="button" variant="outline" onClick={onCancel}>
          Back
        </Button>
      </div>
    );
  }
  const step = steps[0];
  if (!step) {
    if (agreedHere.current) return <PageSkeleton inPage shape="form" label="the next step" />;
    return (
      <div className="grid gap-2">
        <p role="status">There is nothing left here for you to agree to.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => onAgreed(null)}>
            Try again
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Back
          </Button>
        </div>
      </div>
    );
  }
  const { person, item } = step;
  return (
    <section className="grid gap-3" aria-label="Before you go on" data-agreement-step="member">
      <p className="text-sm">
        {steps.length === 1
          ? "One thing to agree to first."
          : `${steps.length} things to agree to first. This is the first.`}
      </p>
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {person.canAgree ? (
        <Agree
          key={`${person.personId}:${item.version.id}`}
          version={item.version}
          forName={person.self ? null : person.name}
          forFirstName={person.firstName}
          reason={item.reason}
          submitLabel={steps.length === 1 ? continueLabel : "Agree"}
          secondary={{ label: "Back", onClick: onCancel }}
          onAgree={async (input: AgreeInput) => {
            const accepted = await forgetAfter(accept, {
              ...input,
              ...(person.self ? {} : { forPersonId: person.personId }),
            });
            agreedHere.current = true;
            setSaid(copyWords(accepted));
            await due.refetch?.();
          }}
        />
      ) : (
        <GuardianAgrees title={item.title} announce>
          <Button type="button" variant="outline" onClick={onCancel}>
            Back
          </Button>
        </GuardianAgrees>
      )}
    </section>
  );
}

export function GuestAgreementStep({
  agreements,
  documents,
  continueLabel = "Agree and pay",
  onAgreed,
  onCancel,
}: {
  agreements: Pick<AgreementsHooks, "useGuestVersions">;
  /** The documents the host's refusal named (a visitor's name no Person). */
  documents: RefusedDocument[];
  continueLabel?: string;
  /** Every document is agreed to: the caller passes these in its buying call, then drops them. */
  onAgreed: (agreed: AgreeInput[]) => void;
  onCancel: () => void;
}) {
  const ids = documents.map((d) => d.versionId);
  const versions = agreements.useGuestVersions(ids);
  // What the visitor gave, by version: in memory only, handed back once, then dropped.
  const [agreed, setAgreed] = useState<AgreeInput[]>([]);
  useForgetOnLeave(() => setAgreed([]));
  if (versions.isPending) return <PageSkeleton inPage shape="form" label="what to agree to" />;
  const found = versions.data?.versions ?? [];
  if (versions.error || found.length !== new Set(ids).size) {
    // A version the host no longer asks for (a new one took effect): start again from "Pay".
    return (
      <div className="grid gap-2">
        <FieldError>
          {versions.error
            ? "We could not load what to agree to. Try again soon."
            : "What must be agreed to has just changed. Please start again."}
        </FieldError>
        <Button type="button" variant="outline" onClick={onCancel}>
          Back
        </Button>
      </div>
    );
  }
  const next = found.find((v) => !agreed.some((a) => a.versionId === v.id));
  if (!next) return <PageSkeleton inPage shape="form" label="the next step" />;
  const toGo = found.length - agreed.length;
  return (
    <section className="grid gap-3" aria-label="Before you pay" data-agreement-step="guest">
      <p className="text-sm">
        {toGo === 1
          ? "One thing to agree to before you pay."
          : `${toGo} things to agree to before you pay. This is the first.`}{" "}
        A copy of each is emailed to you once your payment goes through.
      </p>
      <Agree
        key={next.id}
        version={next}
        submitLabel={toGo === 1 ? continueLabel : "Agree"}
        secondary={{
          label: "Back",
          onClick: () => {
            setAgreed([]);
            onCancel();
          },
        }}
        onAgree={(input) => {
          const all = [...agreed, input];
          if (all.length === found.length) {
            setAgreed([]);
            onAgreed(all);
          } else setAgreed(all);
        }}
      />
    </section>
  );
}
