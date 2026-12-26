// What decides a person's prices, on their page (stage 170, ADRs 2300 and 2301): the cards they
// have shown and until when, one they show now at the desk, and their postcode. Shown only where
// something here says who can have it. The cards are for an account with proof:check; what is
// waiting is answered here as on Cards to check.
import { formatDay } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { GoodUntil } from "../proof/good-until.tsx";
import { useProofAccess } from "../proof/proof-access.tsx";
import { ProofCard } from "../proof/proof-card.tsx";
import { Item } from "../record/details-parts.tsx";

type Proof = CoreOutput<"proof.ofPerson">["items"][number];

export function PersonProof({
  personId,
  name,
  readOnly,
}: {
  personId: string;
  name: string;
  readOnly?: boolean | undefined;
}) {
  const { sellsByWho, checks } = useProofAccess();
  if (!sellsByWho) return null;
  return (
    <>
      {checks ? <Proofs personId={personId} name={name} readOnly={readOnly} /> : null}
      <Postcode personId={personId} readOnly={readOnly} />
    </>
  );
}

const words = (proof: Proof) =>
  proof.state === "approved"
    ? `${proof.kind}, until ${formatDay(proof.goodUntil)}`
    : proof.state === "ended"
      ? `${proof.kind}, ended${proof.goodUntil ? ` ${formatDay(proof.goodUntil)}` : ""}`
      : `${proof.kind}, to check`;

function Proofs({
  personId,
  name,
  readOnly,
}: {
  personId: string;
  name: string;
  readOnly?: boolean | undefined;
}) {
  const list = useOp("proof.ofPerson", { personId });
  const kinds = useOp("proof.kinds", {});
  const again = { invalidates: ["proof.", "subscription."] };
  const decide = useOpMutation("proof.decide", again);
  const give = useOpMutation("proof.give", again);
  const end = useOpMutation("proof.end", again);
  const [adding, setAdding] = useState(false);
  const [kindId, setKindId] = useState("");
  if (!list.data || !kinds.data) return null;
  const open = kinds.data.items;
  // What counts or waits, then the last that ended for a kind with neither.
  const shown = list.data.items.filter(
    (proof, at, all) =>
      proof.state === "approved" ||
      proof.state === "waiting" ||
      (proof.state === "ended" &&
        !all.some(
          (other, place) =>
            other.kindId === proof.kindId &&
            (other.state === "approved" || (other.state === "ended" && place < at)),
        )),
  );
  if (!open.length && !shown.length) return null;
  const kind = open.find((one) => one.id === kindId) ?? open[0];

  async function did(what: Promise<unknown>, said: string) {
    try {
      await what;
      setAdding(false);
      toast.success(said);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Item label="Proof for prices">
      <div className="grid gap-2">
        {shown.length ? (
          <ul className="grid gap-2">
            {shown.map((proof) => (
              <li key={proof.id} className="grid gap-1.5">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span>{words(proof)}</span>
                  {proof.state === "approved" && !readOnly ? (
                    <Button
                      size="inline"
                      variant="link"
                      disabled={end.isPending}
                      aria-label={`End ${proof.kind} for ${name}`}
                      onClick={() => void did(end.mutateAsync({ id: proof.id }), "Ended")}
                    >
                      End it
                    </Button>
                  ) : null}
                </span>
                {proof.cardId ? <ProofCard id={proof.cardId} whose={`${name}'s`} /> : null}
                {proof.state === "waiting" && !readOnly ? (
                  <GoodUntil
                    suggested={proof.suggestedUntil}
                    about={`${name}, ${proof.kind}`}
                    busy={decide.isPending}
                    onYes={(goodUntil) =>
                      void did(
                        decide.mutateAsync({ id: proof.id, yes: true, goodUntil }),
                        `${proof.kind} until ${formatDay(goodUntil)}`,
                      )
                    }
                    onNo={(why) =>
                      void did(
                        decide.mutateAsync({
                          id: proof.id,
                          yes: false,
                          ...(why ? { words: why } : {}),
                        }),
                        `${name} has been told`,
                      )
                    }
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {readOnly || !kind ? null : adding ? (
          <div className="grid gap-2">
            <Select value={kind.id} onValueChange={setKindId}>
              <SelectTrigger className="w-full max-md:h-11" aria-label="Kind of proof">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {open.map((one) => (
                  <SelectItem key={one.id} value={one.id}>
                    {one.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <GoodUntil
              key={kind.id}
              suggested={kind.nextUntil}
              yes="Save"
              about={`${name}, ${kind.name}`}
              busy={give.isPending}
              onYes={(goodUntil) =>
                void did(
                  give.mutateAsync({ personId, kindId: kind.id, goodUntil }),
                  `${kind.name} until ${formatDay(goodUntil)}`,
                )
              }
            />
          </div>
        ) : (
          <Button
            size="inline"
            variant="link"
            className="w-fit"
            aria-label={`Add a card ${name} has shown you`}
            onClick={() => setAdding(true)}
          >
            They showed me a card
          </Button>
        )}
      </div>
    </Item>
  );
}

function Postcode({ personId, readOnly }: { personId: string; readOnly?: boolean | undefined }) {
  const held = useOp("person.postcode.get", { personId });
  const save = useOpMutation("person.postcode.set", { invalidates: ["person.postcode."] });
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  if (!held.data) return null;
  const { postcode } = held.data;
  async function put(next: string | null) {
    try {
      await save.mutateAsync({ personId, postcode: next });
      setEditing(false);
      toast.success(next ? "Postcode saved" : "Postcode removed");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Item label="Postcode">
      {editing ? (
        <Form
          className="flex flex-wrap items-center gap-2"
          aria-label="Postcode"
          onSubmit={(event) => {
            event.preventDefault();
            void put(typed.trim() || null);
          }}
        >
          <Input
            className="w-28 max-md:h-11"
            aria-label="Postcode"
            autoComplete="off"
            maxLength={12}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button type="submit" size="sm" className="max-md:h-11" disabled={save.isPending}>
            Save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="max-md:h-11"
            onClick={() => setEditing(false)}
          >
            Cancel
          </Button>
        </Form>
      ) : (
        <span className="flex flex-wrap items-center gap-x-2">
          {postcode ?? <span className="text-muted-foreground">No postcode</span>}
          {readOnly ? null : (
            <Button
              size="inline"
              variant="link"
              aria-label={postcode ? "Change postcode" : "Add postcode"}
              onClick={() => {
                setTyped(postcode ?? "");
                setEditing(true);
              }}
            >
              {postcode ? "Change" : "Add"}
            </Button>
          )}
        </span>
      )}
    </Item>
  );
}
