// Settings → General: the deployment's base currency (ADR 0101). Every currency field without its
// own currency (deal values, budgets) is shown in it. Admins change it; everyone can see it.
import { COMMON_CURRENCIES, COUNTRY_CODES } from "@composable-os/core/client";
import { renderTerms } from "@composable-os/sdk/messages";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { CountryPicker } from "@composable-os/ui/components/place-inputs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { countryName, countryOfZone } from "@composable-os/ui/lib/places";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { DemoDataCard } from "#/components/settings/demo-data-card";
import { opensWith, read } from "#/lib/page-reads";
import { useGlossary, useSettingName } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/general")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("settings.get", {}),
      read("settings.memberApp", {}),
      page.context.isAdmin && read("setup.status", {}),
      page.context.isAdmin && read("demo.status", {}),
    ]),
  component: GeneralPage,
});

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function GeneralPage() {
  const title = useSettingName("/settings/general", "General");
  const { isAdmin, ai } = Route.useRouteContext();
  const settings = useOp("settings.get", {});
  const update = useOpMutation("settings.update", { invalidates: ["settings."] });
  const [choice, setChoice] = useState<string | null>(null);
  const current = settings.data?.baseCurrency;
  const dirty = choice !== null && choice !== current;
  const codes = [...new Set([...(current ? [current] : []), ...COMMON_CURRENCIES])];

  async function onSave() {
    if (!choice) return;
    try {
      await update.mutateAsync({ baseCurrency: choice });
      toast.success(`Base currency set to ${choice}`);
      setChoice(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title={title}
      back={{ to: "/settings", label: "Settings" }}
      description="Settings for the whole organisation."
      footer={
        isAdmin ? (
          <SaveBar dirty={dirty || update.isPending} message={`Show amounts in ${choice}?`}>
            <Button variant="ghost" onClick={() => setChoice(null)}>
              Cancel
            </Button>
            <Button onClick={onSave} disabled={!dirty || update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      <Card>
        <CardHeader>
          <CardTitle>Base currency</CardTitle>
          <CardDescription>
            Deal values and other amounts are shown in this currency. Changing it relabels amounts;
            it does not convert them.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-1.5">
          <FieldLabel htmlFor="base-currency">Currency</FieldLabel>
          {settings.isPending ? (
            <Skeleton className="h-9 w-64" />
          ) : (
            <Select
              value={choice ?? current ?? "USD"}
              onValueChange={setChoice}
              disabled={!isAdmin}
            >
              <SelectTrigger id="base-currency" className="w-full sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {codes.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code} · {currencyName(code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {!isAdmin && <p className="text-xs text-muted-foreground">Only admins can change it.</p>}
        </CardContent>
      </Card>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Organisation</CardTitle>
          <CardDescription>
            {settings.data?.orgName ?? "No name yet"} · {settings.data?.timezone ?? "UTC"}
          </CardDescription>
        </CardHeader>
        {settings.data?.logo && (
          <CardContent>
            <img
              src={settings.data.logo}
              alt="Organisation logo"
              className="size-12 rounded border object-contain"
            />
          </CardContent>
        )}
      </Card>
      <CountryCard isAdmin={isAdmin} />
      <MemberAppCard isAdmin={isAdmin} />
      {ai && <AssistantNameCard isAdmin={isAdmin} />}
      {isAdmin && <SetupCard />}
      {isAdmin && <DemoDataCard />}
    </PageLayout>
  );
}

/**
 * The business's country (ADR 0023, amended 2026-12-01): a new event's country for tax and a new
 * address start with it, and the country pickers list it first. Until it is set, the one its time
 * zone is in is suggested.
 */
function CountryCard({ isAdmin }: { isAdmin: boolean }) {
  const settings = useOp("settings.get", {});
  const update = useOpMutation("settings.update", { invalidates: ["settings."] });
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  const current = settings.data?.country ?? null;
  const suggested = countryOfZone(settings.data?.timezone);
  const value = choice === undefined ? current : choice;
  async function onSave() {
    try {
      await update.mutateAsync({ country: value });
      toast.success(value ? `The business is in ${countryName(value)}` : "Country cleared");
      setChoice(undefined);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Country</CardTitle>
        <CardDescription>
          Where the business is. A new event's country for tax and a new address start with it, so
          you change it only when something is somewhere else.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1.5">
        <FieldLabel htmlFor="business-country">Country</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <div className="w-full sm:w-72">
            <CountryPicker
              id="business-country"
              countries={COUNTRY_CODES}
              value={value}
              onValueChange={setChoice}
              businessCountry={suggested}
              allowEmpty
              emptyLabel="Not set"
              disabled={!isAdmin}
            />
          </div>
          {isAdmin && choice !== undefined && choice !== current && (
            <Button onClick={onSave} disabled={update.isPending}>
              Save
            </Button>
          )}
          {isAdmin && !current && suggested && choice === undefined && (
            <Button variant="outline" onClick={() => setChoice(suggested)}>
              Use {countryName(suggested)}
            </Button>
          )}
        </div>
        {!isAdmin && <p className="text-xs text-muted-foreground">Only admins can change it.</p>}
      </CardContent>
    </Card>
  );
}

const LOOKS = [
  { key: "light", label: "light" },
  { key: "dark", label: "dark" },
] as const;

/**
 * Whether the customers' phone app is light or dark (stage 141, ADR 2011), for a kind of business
 * that has one. Until someone chooses, the app keeps the look it was built with, and this says so.
 */
function MemberAppCard({ isAdmin }: { isAdmin: boolean }) {
  const app = useOp("settings.memberApp", {});
  const glossary = useGlossary();
  const name = renderTerms("{term:customer} app", glossary);
  const update = useOpMutation("settings.update", { invalidates: ["settings."] });
  if (!app.data?.offered) return null;
  const { mode } = app.data;
  async function choose(next: string) {
    const look = LOOKS.find((l) => l.key === next);
    if (!look || look.key === mode) return;
    try {
      await update.mutateAsync({ memberApp: look.key });
      toast.success(`The ${name} is ${look.label}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>{renderTerms("{Term:customer} app", glossary)}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-1.5">
        <SettingSentence
          before={`The ${name} is`}
          hasAfter={false}
          value={mode ?? "as it was built"}
          selectTriggerProps={{
            value: mode ?? "",
            onValueChange: (next) => void choose(next),
            disabled: !isAdmin || update.isPending,
          }}
          selectTriggerChildren={LOOKS.map((look) => (
            <SelectItem key={look.key} value={look.key}>
              {look.label}
            </SelectItem>
          ))}
          hasSays
          says="A phone shows a change the second time the app is opened after it."
        />
        {!isAdmin && <p className="text-xs text-muted-foreground">Only admins can change it.</p>}
      </CardContent>
    </Card>
  );
}

/** The in-app assistant's display name (ADR 0200). Never "Claude"; the default is "Assistant". */
function AssistantNameCard({ isAdmin }: { isAdmin: boolean }) {
  const settings = useOp("settings.get", {});
  const update = useOpMutation("settings.update", { invalidates: ["settings."] });
  const [name, setName] = useState<string | null>(null);
  const current = settings.data?.assistantName ?? "Assistant";
  const value = name ?? current;
  async function onSave() {
    if (value.trim() === current) return;
    try {
      await update.mutateAsync({ assistantName: value.trim() });
      toast.success(`The assistant is now called ${value.trim()}`);
      setName(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Assistant</CardTitle>
        <CardDescription>
          The name the in-app assistant goes by (Cmd-J, /assistant). It answers with the model
          chosen for the assistant role in Settings → AI.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void onSave();
          }}
        >
          <Field className="grid gap-1.5" need="required" missing="Add a name">
            <FieldLabel htmlFor="assistant-name">Name</FieldLabel>
            <div className="flex flex-wrap gap-2">
              <Input
                id="assistant-name"
                value={value}
                maxLength={40}
                onChange={(event) => setName(event.target.value)}
                disabled={!isAdmin}
                className="w-full sm:w-72"
              />
              {isAdmin && name !== null && name.trim() !== current && (
                <Button type="submit" disabled={update.isPending}>
                  Save
                </Button>
              )}
            </div>
          </Field>
        </Form>
      </CardContent>
    </Card>
  );
}

/**
 * Reopen the setup wizard, and install or remove sample data (ADR 0167). For a product with a
 * setup screen of its own (the gym's "Your gym"), the way to that screen, which holds the
 * organisation's name, time zone, country and currency.
 */
function SetupCard() {
  const { ai } = Route.useRouteContext();
  const navigate = useNavigate();
  const status = useOp("setup.status", {});
  const screen = status.data?.screen;
  const restart = useOpMutation("setup.restart", { invalidates: ["setup."] });
  const remove = useOpMutation("sample.remove", {
    invalidates: ["setup.", "person.", "organisation.", "task."],
  });
  const samples = status.data?.sampleRecords ?? 0;
  if (screen) {
    return (
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{screen.title}</CardTitle>
          <CardDescription>Its name, time zone, country and currency.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <Link to="/setup">Change</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Setup</CardTitle>
        <CardDescription>
          {status.data?.status === "completed"
            ? `Setup is complete. Run it again to change the organisation, ${ai ? "AI, " : ""}policy or sample data.`
            : "Setup was skipped or is unfinished."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await restart.mutateAsync({});
              await navigate({ to: "/setup" });
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          Open the setup wizard
        </Button>
        {samples > 0 && (
          <Button
            variant="outline"
            onClick={async () => {
              try {
                const result = await remove.mutateAsync({});
                toast.success(`Removed ${result.removed} sample records`);
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
            disabled={remove.isPending}
            data-testid="remove-sample-data"
          >
            Remove sample data ({samples})
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
