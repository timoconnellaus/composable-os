// Settings → Agreements → Kept after erase (stage 44 step 8, ADR 0646): how long an erased
// person's acceptances are kept as the business's evidence (a human admin sets it), and finding a
// kept one by the address or the name it holds, for a dispute or a claim, to hold it from the
// purge. The host checks everything: finding and holding need agreements:manage and a person,
// the setting an admin; every search is audited.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { PageLayout } from "#/components/layout/page-layout";
import { formatDateTime } from "#/lib/format";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/agreements/kept")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("agreement.retention", {})]),
  component: KeptPage,
});

function KeptPage() {
  return (
    <PageLayout
      title="Kept after erase"
      back={{ to: "/settings/agreements", label: "Agreements" }}
      description="When a person is erased, their health answers go at once; what they agreed to is kept, no longer theirs, as the business's evidence until the period below ends, then deleted."
    >
      <Retention />
      <Find />
    </PageLayout>
  );
}

function Retention() {
  const retention = useOp("agreement.retention", {});
  const save = useOpMutation("agreement.setRetention", { invalidates: ["agreement."] });
  const [years, setYears] = useState("");
  const [confirm, setConfirm] = useState("");
  const wanted = Number(years);
  const valid = Number.isInteger(wanted) && wanted >= 1 && wanted <= 50;
  // How many kept records the new period makes due at the next daily run: a shorter period is
  // confirmed by typing that number (the host checks it again).
  const ask = useOp("agreement.retention", { years: wanted }, { enabled: valid });
  const purgeable = ask.data?.purgeableAt ?? 0;
  const current = retention.data?.years ?? null;
  const needsConfirm = valid && purgeable > 0 && (current === null || wanted < current);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { years: wanted, ...(needsConfirm ? { confirmPurgeable: Number(confirm) } : {}) },
      {
        onSuccess: () => {
          toast.success("Saved");
          setConfirm("");
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>How long they are kept</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {retention.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : retention.isError ? (
          <FieldError>{errorMessage(retention.error)}</FieldError>
        ) : (
          <p data-testid="agreement-retention">
            {retention.data?.years === null
              ? "The setting cannot be read, so nothing is deleted."
              : `${retention.data?.years} years from each erase.`}{" "}
            {retention.data?.kept ?? 0} kept now, {retention.data?.held ?? 0} on hold.
          </p>
        )}
        <Form onSubmit={submit} noValidate className="grid justify-items-start gap-3">
          <Field
            className="grid gap-1"
            need="required"
            missing="Enter a number of years from 1 to 50"
            empty={!valid}
          >
            <FieldLabel htmlFor="keep-years">Years (1 to 50)</FieldLabel>
            <Input
              id="keep-years"
              type="number"
              min={1}
              max={50}
              className="max-w-28"
              value={years}
              onChange={(e) => setYears(e.target.value)}
            />
          </Field>
          {needsConfirm && (
            <Field
              className="grid gap-1"
              need="required"
              missing={`Type ${purgeable} to confirm`}
              empty={Number(confirm) !== purgeable}
            >
              <FieldLabel htmlFor="keep-confirm">
                {purgeable} kept agreement{purgeable === 1 ? "" : "s"} will be deleted for good at
                the next daily run. Type {purgeable} to confirm.
              </FieldLabel>
              <Input
                id="keep-confirm"
                inputMode="numeric"
                className="max-w-28"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
          )}
          <Button type="submit" variant="outline" disabled={save.isPending}>
            Save
          </Button>
        </Form>
        <p className="text-muted-foreground">
          Admins only. A shorter period deletes evidence for good at the next daily run. How long to
          keep it is a question for the business's lawyer.
        </p>
      </CardContent>
    </Card>
  );
}

/** One kept acceptance, opened: what the record holds (each opening is audited by the host). */
function Opened({ id }: { id: string }) {
  const one = useOp("agreement.acceptance.get", { id });
  if (one.isLoading) return <Skeleton className="h-10 w-full" />;
  if (one.isError) return <FieldError className="w-full">{errorMessage(one.error)}</FieldError>;
  const data = one.data;
  if (!data) return null;
  return (
    <div className="grid w-full gap-1 rounded-md border p-2" data-testid="kept-opened">
      <span>
        How: {data.how}, {data.channel}; by: {data.by}
      </span>
      <span>
        Name typed: <strong>{data.typedName ?? "(not kept)"}</strong>
      </span>
      <span>{data.signature ? "A drawn signature is kept." : "No drawn signature."}</span>
    </div>
  );
}

function Find() {
  const [query, setQuery] = useState<{ email?: string; name?: string } | null>(null);
  const [text, setText] = useState("");
  const found = useOp("agreement.kept.find", query ?? { name: "--" }, { enabled: query !== null });
  const hold = useOpMutation("agreement.kept.hold", { invalidates: ["agreement."] });
  const [opened, setOpened] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    setQuery(value.includes("@") ? { email: value } : { name: value });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Find a kept agreement</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <Form onSubmit={submit}>
          <Field className="grid gap-1" need="required" missing="Type an email address or a name">
            <FieldLabel htmlFor="kept-find">
              The address the copy went to, or the name typed
            </FieldLabel>
            <div className="flex gap-2">
              <Input
                id="kept-find"
                className="max-w-72"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <Button type="submit" variant="outline">
                Find
              </Button>
            </div>
          </Field>
        </Form>
        {query === null ? null : found.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : found.isError ? (
          <FieldError>{errorMessage(found.error)}</FieldError>
        ) : found.data?.items.length ? (
          <ul className="divide-y" data-testid="kept-agreements">
            {found.data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="font-medium">
                  {item.title}, version {item.versionNumber}
                </span>
                <span className="text-muted-foreground">
                  agreed {formatDateTime(item.acceptedAt)}; erased {formatDateTime(item.erasedAt)}
                </span>
                {item.held ? (
                  <Badge variant="secondary">On hold</Badge>
                ) : item.until ? (
                  <span className="text-muted-foreground">
                    kept until {formatDateTime(item.until)}
                  </span>
                ) : null}
                <code className="text-xs">{item.id}</code>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpened(opened === item.id ? null : item.id)}
                >
                  {opened === item.id ? "Close" : "Open"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={hold.isPending}
                  onClick={() =>
                    hold.mutate(
                      { acceptanceId: item.id, held: !item.held },
                      { onError: (error) => toast.error(errorMessage(error)) },
                    )
                  }
                >
                  {item.held ? "Release" : "Hold"}
                </Button>
                {opened === item.id && <Opened id={item.id} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nothing kept matches.</p>
        )}
      </CardContent>
    </Card>
  );
}
