// Friends and rewards on a person's page (stage 189): who they brought and how far each has got, who
// brought them, the milestones they reached, and what they were given, to hand over or take back.
// Nothing for somebody with none of it.
import { rewardFor, rewardStands } from "@composable-os/client";
import { formatDay } from "@composable-os/sdk/display";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { formatMoney } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { type PersonRewards as Rewards, staffStage } from "./words";

type Reward = Rewards["rewards"][number];

export function PersonRewards({
  personId,
  name,
  zone,
}: {
  personId: string;
  name: string;
  zone: string | undefined;
}) {
  const list = useOp("reward.list", { personId });
  const settings = useOp("reward.settings", {});
  const handOver = useOpMutation("reward.handOver", { invalidates: ["reward."] });
  const [taking, setTaking] = useState<Reward | null>(null);
  if (list.isError) return <FieldError>{errorMessage(list.error)}</FieldError>;
  if (!list.data) return null;
  const { friends, broughtBy, milestones, rewards } = list.data;
  if (!friends.length && !broughtBy && !milestones.length && !rewards.length) return null;
  const at = zone ?? "UTC";
  const currency = settings.data?.currency;

  /** What else staff can see of one: what is left of it, and why it was taken back. */
  const more = (one: Reward) =>
    [
      one.state === "taken_back" ? `Taken back${one.takenWhy ? `: ${one.takenWhy}` : ""}` : null,
      one.state === "waiting" && one.left && currency
        ? `${formatMoney(one.left, currency)} still to come off`
        : null,
      one.movedTo ? `Next payment moved to ${formatDay(one.movedTo, { zone: at })}` : null,
    ]
      .filter(Boolean)
      .join(". ");
  return (
    <section className="grid gap-2" aria-label="Friends and rewards">
      <h3 className="text-sm font-medium">Friends and rewards</h3>
      {broughtBy ? (
        <p className="text-sm">
          {name} joined through{" "}
          <Link
            to="/people/$id"
            params={{ id: broughtBy.id }}
            className="underline underline-offset-4"
          >
            {broughtBy.name}
          </Link>
          .
        </p>
      ) : null}
      {milestones.length ? (
        <p className="text-sm">
          {`Reached ${milestones
            .slice(0, 3)
            .map((m) => rewardFor({ why: "milestone", friend: null, milestone: m }))
            .join(", ")}.`}
        </p>
      ) : null}
      {friends.length ? (
        <ul className="divide-y rounded-md border text-sm" aria-label="Friends they brought">
          {friends.map((friend) => (
            <li key={friend.id} className="px-4 py-3">
              <p className="font-medium">
                {friend.personId ? (
                  <Link
                    to="/people/$id"
                    params={{ id: friend.personId }}
                    className="break-words hover:underline"
                  >
                    {friend.name}
                  </Link>
                ) : (
                  friend.name
                )}
              </p>
              <p className="text-muted-foreground">{staffStage(friend, at)}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {rewards.length ? (
        <ul className="divide-y rounded-md border text-sm" aria-label="What they were given">
          {rewards.map((one) => (
            <li key={one.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">{rewardFor(one)}</p>
                <p className="text-muted-foreground">
                  {one.state === "taken_back" ? one.words : rewardStands(one, at)}
                </p>
                {more(one) ? <p>{more(one)}</p> : null}
              </div>
              {one.what === "words" && one.state === "waiting" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="max-md:min-h-11"
                  disabled={handOver.isPending}
                  aria-label={`Handed over: ${one.words}`}
                  onClick={() =>
                    handOver.mutate(
                      { id: one.id },
                      { onError: (error) => toast.error(errorMessage(error)) },
                    )
                  }
                >
                  Handed over
                </Button>
              ) : null}
              {one.mayTakeBack ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="max-md:min-h-11"
                  aria-label={`Take back: ${one.words}`}
                  onClick={() => setTaking(one)}
                >
                  Take back
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {taking ? <TakeBack reward={taking} name={name} onClose={() => setTaking(null)} /> : null}
    </section>
  );
}

function TakeBack({
  reward,
  name,
  onClose,
}: {
  reward: Reward;
  name: string;
  onClose: () => void;
}) {
  const take = useOpMutation("reward.takeBack", { invalidates: ["reward.", "credit."] });
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Take back a reward"
      description={`${name}: ${reward.words}`}
      footer={
        <Button type="submit" form="take-back" variant="destructive" disabled={take.isPending}>
          Take it back
        </Button>
      }
    >
      <Form
        id="take-back"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          take.mutateAsync({ id: reward.id, why: reason.trim() }).then(
            () => {
              toast.success("Taken back");
              onClose();
            },
            (error: unknown) => setProblem(errorMessage(error)),
          );
        }}
      >
        <p className="text-sm">
          {`What ${name} has used stays theirs. They aren't told, so tell them yourself.`}
        </p>
        <Field need="required" missing="Say why" className="gap-2">
          <FieldLabel htmlFor="take-back-why">Why, for staff</FieldLabel>
          <Input
            id="take-back-why"
            maxLength={200}
            autoComplete="off"
            className="max-md:h-11"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Form>
    </ItemSheet>
  );
}
