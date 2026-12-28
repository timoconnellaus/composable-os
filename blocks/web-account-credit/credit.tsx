// Credit (stage 155), for the web: what the signed-in customer has to spend with the business, what
// is kept for an order they haven't paid yet, what runs out next, and what went in and out, newest
// first, in plain words. A child they act for has their own (credit.mine: their own and their
// children's, never another member's). A gift card's code is added here. Shown in My account when
// the host lists the section (`me.portal`). Laid out as the payments list of
// .kim/mockups/gym/gym-credit/member.html (`?s=member`).
import {
  accountDay,
  CREDIT_NOT_CASH_WORDS,
  type CreditHooks,
  creditErrorWords,
  creditNotes,
  formatDay,
  formatMinor,
  type PersonCredit,
  signedMoney,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/** The hooks this section calls (`createCreditHooks`). */
export type YourCreditHooks = Pick<CreditHooks, "useCredit" | "useAddGiftCard">;

/** How many lines show before "Show all". */
const FIRST = 5;

export function YourCredit({ credit }: { credit: YourCreditHooks }) {
  const mine = credit.useCredit();
  if (mine.isPending) return <PageSkeleton inPage shape="list" label="your credit" />;
  if (mine.error || !mine.data) {
    return (
      <div className="grid gap-2">
        <FieldError>We could not load your credit.</FieldError>
        <div>
          <Button type="button" variant="outline" onClick={() => mine.refetch?.()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  const { currency, people, giftCards } = mine.data;
  if (!currency) return <p className="text-muted-foreground text-sm">You have no credit yet.</p>;
  // Themselves, and each child with something to show.
  const shown = people.filter((p) => p.self || p.balance > 0 || p.held > 0 || p.history.length);
  return (
    <div className="grid gap-6">
      {shown.map((person) => (
        <OnePerson
          key={person.personId}
          person={person}
          currency={currency}
          named={shown.length > 1}
        />
      ))}
      <p className="text-muted-foreground text-sm">{CREDIT_NOT_CASH_WORDS}</p>
      {giftCards ? <AddGiftCard credit={credit} people={people} onAdded={mine.refetch} /> : null}
    </div>
  );
}

function OnePerson({
  person,
  currency,
  named,
}: {
  person: PersonCredit;
  currency: string;
  /** More than one person has credit: say whose this is. */
  named: boolean;
}) {
  const [all, setAll] = useState(false);
  const lines = all ? person.history : person.history.slice(0, FIRST);
  const whose = person.self ? "You" : person.name;
  return (
    <div className="grid gap-3" data-person={person.personId}>
      <div className="grid gap-1">
        {named ? <h3 className="font-medium">{whose}</h3> : null}
        <p className="text-2xl font-semibold tabular-nums">
          {formatMinor(person.balance, currency)} to spend
        </p>
        {creditNotes(person, currency).map((note) => (
          <p key={note} className="text-sm">
            {note}
          </p>
        ))}
      </div>
      {lines.length ? (
        <ul
          className="divide-y rounded-md border"
          aria-label={person.self ? "What went in and out" : `What went in and out for ${whose}`}
        >
          {lines.map((line) => (
            <li key={line.id} className="flex items-baseline justify-between gap-4 p-3">
              <div className="grid min-w-0 gap-0.5">
                <span className="break-words">{line.words}</span>
                <span className="text-muted-foreground text-sm">
                  {accountDay(line.at)}
                  {line.useBy ? ` · use it by ${formatDay(line.useBy)}` : ""}
                </span>
              </div>
              <span className="shrink-0 tabular-nums">{signedMoney(line.amount, currency)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {!all && person.history.length > FIRST ? (
        <div>
          <Button type="button" variant="outline" onClick={() => setAll(true)}>
            Show everything
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** "+ Add a gift card": its code, and whose credit it goes to when they act for a child. */
function AddGiftCard({
  credit,
  people,
  onAdded,
}: {
  credit: YourCreditHooks;
  people: readonly PersonCredit[];
  onAdded: (() => unknown) | undefined;
}) {
  const add = credit.useAddGiftCard();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [whose, setWhose] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const me = people.find((p) => p.self);
  const chosen = people.find((p) => p.personId === whose) ?? me;
  return (
    <div className="grid gap-2">
      {said ? <p role="status">{said}</p> : null}
      {open ? (
        <Form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setProblem(null);
            try {
              const added = await add.mutateAsync({
                code,
                ...(chosen && !chosen.self ? { forPersonId: chosen.personId } : {}),
              });
              const amount = formatMinor(added.amount, added.currency);
              setSaid(
                chosen && !chosen.self
                  ? `Added ${amount} to ${chosen.name}'s credit.`
                  : `Added ${amount} to your credit.`,
              );
              setCode("");
              setOpen(false);
              onAdded?.();
            } catch (error) {
              setProblem(creditErrorWords(error));
            }
          }}
        >
          <Field need="required" missing="Add the gift card's code" className="gap-1">
            <FieldLabel htmlFor="add-gift-card">Gift card code</FieldLabel>
            <Input
              id="add-gift-card"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          {people.length > 1 ? (
            <div className="grid gap-1">
              <span id="credit-for" className="text-sm font-medium">
                Who is it for?
              </span>
              <ToggleGroup
                type="single"
                variant="outline"
                size="touch"
                spacing={1}
                className="flex-wrap"
                aria-labelledby="credit-for"
                value={chosen?.personId ?? ""}
                onValueChange={(id: string) => id && setWhose(id)}
              >
                {people.map((p) => (
                  <ToggleGroupItem key={p.personId} value={p.personId}>
                    {p.self ? "Me" : p.name}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          ) : null}
          {problem ? <FieldError>{problem}</FieldError> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={add.isPending}>
              Add gift card
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </Form>
      ) : (
        <div>
          <Button
            type="button"
            variant="link"
            className="h-auto min-h-11 p-0"
            onClick={() => {
              setSaid(null);
              setOpen(true);
            }}
          >
            + Add a gift card
          </Button>
        </div>
      )}
    </div>
  );
}
