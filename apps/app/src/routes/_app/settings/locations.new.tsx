// Settings → Locations → Add a location (stage 168, ADR 2284): its name and address, copied from
// one there is; then which plans work there, each answered, none answered for you. It is added
// once every plan has an answer, and then opens on what is different there. Drawn from
// .kim/mockups/gym/more-than-one-location/index.html, screens 2 to 5.
import { say } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import {
  blankLocation,
  createOf,
  type LocationDraft,
  LocationFields,
} from "#/components/locations/location-form";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/locations/new")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("location.list", {}), read("location.plans", {})]),
  component: AddLocationPage,
});

const BACK = { to: "/settings/locations", label: "Locations" } as const;
const FORM = "add-location";
const NOTHING = "nothing";
const keyOf = (plan: { object: string; id: string }) => `${plan.object} ${plan.id}`;

function AddLocationPage() {
  const navigate = useNavigate();
  const locations = useOp("location.list", {});
  const plans = useOp("location.plans", {});
  const create = useOpMutation("location.create", {
    invalidates: ["location.", "openingHours.", "record.", "schema.", "x."],
  });
  const open = (locations.data?.items ?? []).filter((l) => l.state === "open");
  const main = open[0];
  const [edited, setEdited] = useState<LocationDraft | null>(null);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [step, setStep] = useState<"details" | "plans">("details");
  const [works, setWorks] = useState<Record<string, boolean>>({});

  if (!main || !plans.data) {
    const failed = locations.isError ? locations : plans.isError ? plans : null;
    return (
      <PageLayout title="Add a location" back={BACK}>
        {failed ? (
          <ErrorState
            title="This page could not be loaded"
            error={failed.error}
            onRetry={() => void failed.refetch()}
          />
        ) : (
          <Skeleton className="h-64" />
        )}
      </PageLayout>
    );
  }
  const draft = edited ?? blankLocation(main.timezone);
  const from = copyFrom ?? main.id;
  const questions = plans.data.items;
  const left = questions.filter((q) => !(keyOf(q) in works)).length;

  async function add() {
    try {
      const made = await create.mutateAsync({
        ...createOf(draft),
        ...(from === NOTHING ? {} : { copyFrom: from }),
        plans: questions.map((q) => ({
          object: q.object,
          id: q.id,
          works: works[keyOf(q)] === true,
        })),
      });
      toast.success(`${made.name} added`);
      // In this page's place: going back must not offer to add it again.
      await navigate({
        to: "/settings/locations/$id",
        params: { id: made.id },
        replace: true,
      });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  if (step === "details") {
    return (
      <PageLayout
        title="Add a location"
        back={BACK}
        actions={
          <Button type="submit" form={FORM} className="max-md:h-11" disabled={create.isPending}>
            {questions.length ? "Next" : "Add"}
          </Button>
        }
      >
        <Form
          id={FORM}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (questions.length) setStep("plans");
            else void add();
          }}
        >
          <LocationFields value={draft} onChange={(change) => setEdited({ ...draft, ...change })} />
          <Field className="grid gap-1.5">
            <FieldLabel htmlFor="copy-from">Copy the set-up from</FieldLabel>
            <Select value={from} onValueChange={setCopyFrom}>
              <SelectTrigger id="copy-from" className="w-full max-md:h-11 sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {open.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
                <SelectItem value={NOTHING}>nowhere, start empty</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">
              {say("Its hours and rooms. No {term:customers}, bookings or payments.")}
            </p>
          </Field>
        </Form>
      </PageLayout>
    );
  }
  return (
    <PageLayout
      title={`Which plans work at ${draft.name.trim()}?`}
      back={BACK}
      actions={
        <>
          <Button variant="outline" className="max-md:h-11" onClick={() => setStep("details")}>
            Back
          </Button>
          <Button
            className="max-md:h-11"
            disabled={left > 0 || create.isPending}
            onClick={() => void add()}
          >
            {create.isPending ? "Adding…" : "Add"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ItemGroup className="w-full gap-2">
          {questions.map((q) => {
            const key = keyOf(q);
            return (
              <Item key={key} variant="outline" size="sm">
                <ItemContent className="min-w-0">
                  <ItemTitle className="wrap-break-word">{q.title}</ItemTitle>
                  <ItemDescription>
                    {q.holders === 1 ? "1 person" : `${q.holders} people`}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    aria-label={q.title}
                    value={key in works ? (works[key] ? "yes" : "no") : ""}
                    onValueChange={(v) => {
                      if (v) setWorks((w) => ({ ...w, [key]: v === "yes" }));
                    }}
                  >
                    <ToggleGroupItem value="yes" className="px-4 max-md:h-11">
                      Yes
                    </ToggleGroupItem>
                    <ToggleGroupItem value="no" className="px-4 max-md:h-11">
                      No
                    </ToggleGroupItem>
                  </ToggleGroup>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
        <p className="text-sm text-muted-foreground">
          {left
            ? `${left} still ${left === 1 ? "needs" : "need"} an answer.`
            : say(
                `{Term:customers} who have a plan you said yes to can use ${draft.name.trim()} as soon as it is added.`,
              )}
        </p>
      </div>
    </PageLayout>
  );
}
