// The first-run setup wizard (ADR 0167). Admins land here on their first visit after install,
// until they finish or skip it. Every step saves as it goes (setup.save), so it can be left and
// resumed; each real change goes through its own operation (settings.update, policy.update,
// sample.install / sample.remove).
//
// A product with a setup screen of its own (the gym's "Your gym") shows that one screen instead
// (components/setup/own-setup.tsx), in a frame without the menu (routes/_app.tsx).

import {
  COMMON_CURRENCIES,
  COUNTRY_CODES,
  POLICY_PRESETS,
  type PolicyPreset,
} from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { CountryPicker, TimeZonePicker } from "@composable-os/ui/components/place-inputs";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { countryOfZone } from "@composable-os/ui/lib/places";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2Icon, FileUpIcon, PlugZapIcon, SparklesIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { AiSetupSummaryView } from "#/components/setup/ai-summary";
import { OwnSetup } from "#/components/setup/own-setup";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { browserTimeZone } from "#/lib/time-zones";
import { useProductName } from "../../components/product-name.ts";

export const Route = createFileRoute("/_app/setup")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      async (client) => {
        const { step, screen } = await read("setup.status", {})(client);
        // The step it opens on, for an admin, where the product has no setup of its own.
        if (!page.context.isAdmin || screen) return;
        if (step === "ai" && page.context.ai) await read("ai.settings", {})(client);
        else if (step === "ai" || step === "policy") await read("policy.get", {})(client);
      },
      read("settings.get", {}),
    ]),
  component: SetupPage,
});

const STEPS = ["admin", "organisation", "ai", "policy", "connect", "sample"] as const;
type Step = (typeof STEPS)[number];

const STEP_TITLES: Record<Step, string> = {
  admin: "Your account",
  organisation: "Organisation",
  ai: "AI",
  policy: "Approval policy",
  connect: "Connect and import",
  sample: "Sample data",
};

const PRESET_COPY: Record<PolicyPreset, { title: string; description: string }> = {
  cautious: {
    title: "Cautious",
    description: "AI may read freely. Every change it proposes waits for a person to approve.",
  },
  balanced: {
    title: "Balanced",
    description:
      "AI makes single-record changes; bulk changes, deletes and outbound actions wait for review.",
  },
  autonomous: {
    title: "Autonomous",
    description: "AI makes most changes; large deletes and schema or extension changes still wait.",
  },
};

const MAX_LOGO_BYTES = 140_000;

function SetupPage() {
  const productName = useProductName();
  const { isAdmin, ai } = Route.useRouteContext();
  // The step about AI is not asked while AI is off (ADR 1800); one left on it carries on after it.
  const steps: readonly Step[] = ai ? STEPS : STEPS.filter((s) => s !== "ai");
  const navigate = useNavigate();
  const status = useOp("setup.status", {});
  const save = useOpMutation("setup.save", { invalidates: ["setup."] });
  const finish = useOpMutation("setup.finish", { invalidates: ["setup."] });
  const [step, setStep] = useState<Step | null>(null);

  useEffect(() => {
    if (status.data && step === null) {
      setStep(status.data.step === "ai" && !ai ? "policy" : status.data.step);
    }
  }, [status.data, step, ai]);

  if (!isAdmin) {
    return (
      <PageLayout title="Setup">
        <p className="text-sm text-muted-foreground">
          An admin sets it up. Ask one to finish setup.
        </p>
      </PageLayout>
    );
  }
  if (status.isError) {
    return (
      <PageLayout title={`Set up ${productName}`}>
        <ErrorState
          title="Setup could not be loaded"
          error={status.error}
          onRetry={() => void status.refetch()}
        />
      </PageLayout>
    );
  }
  if (status.isPending || step === null) {
    return (
      <PageLayout title={`Set up ${productName}`}>
        <Skeleton className="h-64 w-full" />
      </PageLayout>
    );
  }

  // The product's own screen, in place of the steps.
  const { screen } = status.data;
  if (screen) return <OwnSetup setup={{ ...status.data, screen }} />;

  const index = steps.indexOf(step);
  async function go(next: Step | "done", data?: Record<string, unknown>) {
    try {
      if (next === "done") {
        await finish.mutateAsync({ outcome: "completed" });
        toast.success("Setup complete");
        await navigate({ to: "/" });
        return;
      }
      await save.mutateAsync({ step: next, ...(data ? { data } : {}) });
      setStep(next);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  async function skip() {
    try {
      await finish.mutateAsync({ outcome: "skipped" });
      toast.message("Setup skipped. You can finish it any time from Settings → General.");
      await navigate({ to: "/" });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  const next = (data?: Record<string, unknown>) =>
    go((steps[index + 1] as Step | undefined) ?? "done", data);
  const back = index > 0 ? () => setStep(steps[index - 1] as Step) : undefined;

  return (
    <PageLayout
      title={`Set up ${productName}`}
      description={`Step ${index + 1} of ${steps.length}: ${STEP_TITLES[step]}`}
      actions={
        // Not while the product requires something not chosen yet (the gym's time zone).
        status.data.needs.length === 0 ? (
          <Button
            variant="ghost"
            onClick={skip}
            disabled={finish.isPending}
            data-testid="setup-skip"
          >
            Skip setup
          </Button>
        ) : undefined
      }
    >
      <ol className="mb-4 flex flex-wrap gap-1.5" aria-label="Setup steps">
        {steps.map((s, i) => (
          <li key={s}>
            <Badge variant={i === index ? "default" : i < index ? "secondary" : "outline"}>
              {i + 1}. {STEP_TITLES[s]}
            </Badge>
          </li>
        ))}
      </ol>
      <div data-testid={`setup-step-${step}`}>
        {step === "admin" && <AdminStep onNext={() => next()} />}
        {step === "organisation" && <OrganisationStep onNext={next} onBack={back} />}
        {step === "ai" && <AiStep onNext={next} onBack={back} />}
        {step === "policy" && <PolicyStep onNext={next} onBack={back} />}
        {step === "connect" && <ConnectStep onNext={() => next()} onBack={back} />}
        {step === "sample" && <SampleStep onFinish={() => go("done")} onBack={back} />}
      </div>
    </PageLayout>
  );
}

function StepCard({
  title,
  description,
  children,
  onBack,
  onNext,
  nextLabel = "Continue",
  busy = false,
}: {
  title: string;
  description: ReactNode;
  children?: ReactNode;
  onBack?: (() => void) | undefined;
  onNext: () => void;
  nextLabel?: string;
  busy?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onNext();
          }}
        >
          {children}
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            {onBack ? (
              <Button type="button" variant="outline" onClick={onBack}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={busy} data-testid="setup-next">
              {busy ? "Saving…" : nextLabel}
            </Button>
          </div>
        </Form>
      </CardContent>
    </Card>
  );
}

function AdminStep({ onNext }: { onNext: () => void }) {
  const { principal } = Route.useRouteContext();
  return (
    <StepCard
      title="You are the first admin"
      description="You created the first account, so you are its admin. Only you can sign up until you invite others or allow sign-up."
      onNext={onNext}
      nextLabel="Continue"
    >
      <div className="rounded-lg border p-3 text-sm" data-testid="setup-identity">
        <div className="font-medium">{principal.name || principal.email}</div>
        <div className="text-muted-foreground">{principal.email}</div>
        <Badge variant="secondary" className="mt-2">
          Admin · email and password
        </Badge>
      </div>
    </StepCard>
  );
}

function OrganisationStep({
  onNext,
  onBack,
}: {
  onNext: (data?: Record<string, unknown>) => void;
  onBack?: (() => void) | undefined;
}) {
  const settings = useOp("settings.get", {});
  // The time zone saved here may be what the product requires before setup closes.
  const update = useOpMutation("settings.update", { invalidates: ["settings.", "setup."] });
  const [name, setName] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [currency, setCurrency] = useState<string | null>(null);
  const [timezone, setTimezone] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null | undefined>(undefined);
  if (!settings.data) return <Skeleton className="h-64 w-full" />;
  const current = settings.data;
  const tz = timezone ?? (current.timezone === "UTC" ? browserTimeZone() : current.timezone);
  // The country starts as the one the zone is in (U22): a gym in Australia/Sydney is in Australia.
  const place = country === undefined ? (current.country ?? countryOfZone(tz)) : country;
  const shownLogo = logo === undefined ? current.logo : logo;

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("That image is too large; use one under 140 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogo(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save() {
    const orgName = (name ?? current.orgName ?? "").trim();
    try {
      await update.mutateAsync({
        orgName,
        baseCurrency: currency ?? current.baseCurrency,
        timezone: tz,
        country: place,
        ...(logo !== undefined ? { logo } : {}),
      });
      onNext({ organisation: true });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <StepCard
      title="Your organisation"
      description="Its name and logo appear in the app. Amounts are shown in the base currency; dates in its time zone. New events and addresses start in its country."
      onBack={onBack}
      onNext={save}
      busy={update.isPending}
    >
      <Field className="grid gap-1.5" need="required" missing="Add your organisation's name">
        <FieldLabel htmlFor="org-name">Organisation name</FieldLabel>
        <Input
          id="org-name"
          value={name ?? current.orgName ?? ""}
          onChange={(e) => setName(e.target.value)}
          placeholder="Acme Ltd"
        />
      </Field>
      <Field need="optional" className="grid gap-1.5">
        <FieldLabel htmlFor="org-logo">Logo</FieldLabel>
        <div className="flex flex-wrap items-center gap-3">
          {shownLogo && (
            <img
              src={shownLogo}
              alt="Logo preview"
              className="size-10 rounded border object-contain"
            />
          )}
          <Input
            id="org-logo"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
            className="w-full sm:w-72"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          {shownLogo && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setLogo(null)}>
              Remove
            </Button>
          )}
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="org-currency">Base currency</FieldLabel>
          <Select value={currency ?? current.baseCurrency} onValueChange={setCurrency}>
            <SelectTrigger id="org-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([current.baseCurrency, ...COMMON_CURRENCIES])].map((code) => (
                <SelectItem key={code} value={code}>
                  {code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="org-timezone">Time zone</FieldLabel>
          <TimeZonePicker
            id="org-timezone"
            value={tz}
            onValueChange={(zone) => zone && setTimezone(zone)}
          />
        </Field>
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="org-country">Country</FieldLabel>
          <CountryPicker
            id="org-country"
            countries={COUNTRY_CODES}
            value={place}
            onValueChange={setCountry}
            businessCountry={countryOfZone(tz)}
            allowEmpty
          />
        </Field>
      </div>
    </StepCard>
  );
}

function AiStep({
  onNext,
  onBack,
}: {
  onNext: (data?: Record<string, unknown>) => void;
  onBack?: (() => void) | undefined;
}) {
  // What the deployment's model roles resolve to, as Settings → AI shows them. Nothing is saved
  // here: the step describes the real configuration and links to where it is changed.
  const settings = useOp("ai.settings", {});
  return (
    <StepCard
      title="AI"
      description="The assistant, summaries, search and widget descriptions use AI models through named roles. This is how this deployment is set up."
      onBack={onBack}
      onNext={() => onNext({ ai: true })}
      nextLabel="Keep this and continue"
      busy={settings.isPending}
    >
      {settings.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : settings.data ? (
        <AiSetupSummaryView settings={settings.data} />
      ) : (
        <FieldError>{errorMessage(settings.error)}</FieldError>
      )}
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>
          To switch a role to another model or provider, or to add a provider key (kept as a secret,
          never in the database), use Settings → AI, now or any time later.
        </p>
        <p>
          Model role presets, such as <code>deepseek-flash</code>, are chosen when the deployment is
          installed or redeployed (<code>create-composable-os --model-roles</code>).
        </p>
      </div>
      <Button variant="outline" asChild className="h-auto w-fit justify-start gap-3 p-3">
        <Link to="/settings/ai" target="_blank" data-testid="setup-ai-settings">
          <SparklesIcon className="size-5" aria-hidden />
          <span className="grid text-left">
            <span>Change models or add a key</span>
            <span className="text-xs font-normal text-muted-foreground">Settings → AI</span>
          </span>
        </Link>
      </Button>
    </StepCard>
  );
}

function PolicyStep({
  onNext,
  onBack,
}: {
  onNext: (data?: Record<string, unknown>) => void;
  onBack?: (() => void) | undefined;
}) {
  const policy = useOp("policy.get", {});
  const update = useOpMutation("policy.update", { invalidates: ["policy."] });
  const [selected, setSelected] = useState<PolicyPreset | null>(null);
  const value = selected ?? policy.data?.preset ?? "cautious";
  async function save() {
    // Until the current preset has loaded, `value` is only the fallback: saving it then would
    // silently change the policy (Next is disabled meanwhile; this guards a fast click).
    if (!policy.data) return;
    try {
      if (value !== policy.data?.preset) await update.mutateAsync({ preset: value });
      onNext({ policy: value });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <StepCard
      title="How much may AI do without asking?"
      description="Changes above this line wait in the Approvals inbox for a person. You can change it in Settings → Approval policy."
      onBack={onBack}
      onNext={save}
      busy={update.isPending || policy.isPending}
    >
      <RadioGroup
        value={value}
        onValueChange={(v) => setSelected(v as PolicyPreset)}
        aria-label="Approval policy preset"
        className="grid gap-2"
      >
        {POLICY_PRESETS.map((preset) => (
          <FieldLabel
            key={preset}
            htmlFor={`setup-preset-${preset}`}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
          >
            <RadioGroupItem id={`setup-preset-${preset}`} value={preset} className="mt-0.5" />
            <div className="grid gap-1">
              <span className="font-medium">{PRESET_COPY[preset].title}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {PRESET_COPY[preset].description}
              </span>
            </div>
          </FieldLabel>
        ))}
      </RadioGroup>
    </StepCard>
  );
}

function ConnectStep({
  onNext,
  onBack,
}: {
  onNext: () => void;
  onBack?: (() => void) | undefined;
}) {
  return (
    <StepCard
      title="Bring in your contacts (optional)"
      description="Connect a mailbox and calendar to sync people and meetings, or import a spreadsheet. You can do either later."
      onBack={onBack}
      onNext={onNext}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" asChild className="h-auto justify-start gap-3 p-3">
          <Link to="/settings/integrations" target="_blank">
            <PlugZapIcon className="size-5" aria-hidden />
            <span className="grid text-left">
              <span>Connect Google or Microsoft</span>
              <span className="text-xs font-normal text-muted-foreground">
                Settings → Integrations
              </span>
            </span>
          </Link>
        </Button>
        <Button variant="outline" asChild className="h-auto justify-start gap-3 p-3">
          <Link to="/import" target="_blank">
            <FileUpIcon className="size-5" aria-hidden />
            <span className="grid text-left">
              <span>Import a CSV</span>
              <span className="text-xs font-normal text-muted-foreground">
                People or organisations
              </span>
            </span>
          </Link>
        </Button>
      </div>
    </StepCard>
  );
}

function SampleStep({
  onFinish,
  onBack,
}: {
  onFinish: () => void;
  onBack?: (() => void) | undefined;
}) {
  const status = useOp("setup.status", {});
  const install = useOpMutation("sample.install", {
    invalidates: ["setup.", "person.", "organisation.", "task."],
  });
  const remove = useOpMutation("sample.remove", {
    invalidates: ["setup.", "person.", "organisation.", "task."],
  });
  const installed = (status.data?.sampleRecords ?? 0) > 0;
  return (
    <StepCard
      title="Try it with sample data (optional)"
      description="A few sample organisations, people and tasks, marked “(sample)”, to explore with. Remove them in one click, here or in Settings → General."
      onBack={onBack}
      onNext={onFinish}
      nextLabel="Finish setup"
    >
      {installed ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm" data-testid="sample-installed">
            <CheckCircle2Icon className="size-4 text-success" aria-hidden />
            {status.data?.sampleRecords} sample records installed
          </span>
          <Button
            type="button"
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
          >
            {remove.isPending ? "Removing…" : "Remove sample data"}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={async () => {
            try {
              await install.mutateAsync({});
              toast.success("Sample data installed");
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
          disabled={install.isPending}
        >
          {install.isPending ? "Installing…" : "Install sample data"}
        </Button>
      )}
    </StepCard>
  );
}
