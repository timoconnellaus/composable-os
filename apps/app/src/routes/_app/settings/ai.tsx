// Settings → AI (admins, ADRs 0150-0155): each model role's provider, model, capabilities,
// fallback and where the setting comes from, with Edit (capability-checked by ai.updateRole) and
// Test and a review-independence warning; where a Bedrock model is called (its profile); which
// providers are ready (keys are the operator's secrets, never set or shown here); usage and spend
// per role from the host's own count, priced from the catalogue (stage 71); and search by meaning.
// The Judge section (components/settings/judge-section.tsx, ADR 0234) holds Jev's Test, the
// adjudicator's reviewer, each placement's switch and its spend.

import { formatMajor } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { host } from "@composable-os/hosts/active";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2Icon,
  CircleAlertIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LockIcon,
  PencilIcon,
  PlayIcon,
  XCircleIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { PageLayout } from "#/components/layout/page-layout";
import { CacheSection } from "#/components/settings/cache-section";
import { JudgeSection } from "#/components/settings/judge-section";
import { onlyWithAi } from "#/lib/ai";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/ai")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  beforeLoad: onlyWithAi,
  loader: (page) =>
    opensWith(page, [
      page.context.isAdmin && read("ai.settings", {}),
      page.context.isAdmin && read("judge.get", {}),
      page.context.isAdmin && read("ai.cacheSettings", {}),
      page.context.isAdmin && read("ai.usage", { days: 7 }, { staleTime: 5 * 60_000 }),
    ]),
  component: AiSettingsPage,
});

type Settings = CoreOutput<"ai.settings">;
type Role = Settings["roles"][number];
type Provider = Settings["providers"][number];
type ProviderId = Provider["id"];
type Capabilities = Role["capabilities"];
type TestResult = CoreOutput<"ai.testRole">;

const DOCS_URL = `https://github.com/${host.updateRepository}/blob/main/docs/deploying.md#in-app-ai`;

const ROLE_TITLES: Record<string, string> = {
  build: "Build",
  "assistant.core": "Assistant",
  "assistant.subagent": "Agents",
  summarise: "Summarise",
  extract: "Extract",
  classify: "Classify",
  embed: "Embeddings",
  vision: "Vision",
  review: "Review",
  "dictation.cleanup": "Dictation cleanup",
  transcribe: "Speech to text",
  speak: "Speech",
};

type Thinking = NonNullable<Role["params"]["thinking"]>;
const THINKING_DEFAULT = "__default__";
const THINKING_OPTIONS: { value: string; label: string }[] = [
  { value: THINKING_DEFAULT, label: "Provider default" },
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
  { value: "low", label: "On, low" },
  { value: "medium", label: "On, medium" },
  { value: "high", label: "On, high" },
];

function thinkingValue(thinking: Role["params"]["thinking"]): string {
  if (thinking === undefined) return THINKING_DEFAULT;
  if (thinking === true) return "on";
  if (thinking === false) return "off";
  return thinking;
}

function thinkingFrom(value: string): Thinking | undefined {
  if (value === THINKING_DEFAULT) return undefined;
  if (value === "on") return true;
  if (value === "off") return false;
  return value as Thinking;
}

function thinkingLabel(thinking: Role["params"]["thinking"]): string {
  if (thinking === undefined) return "thinking: provider default";
  if (thinking === false) return "thinking off";
  if (thinking === true) return "thinking on";
  return `thinking ${thinking}`;
}

/** USD per million tokens, short. */
function perMillion(n: number): string {
  return formatMajor(n, "USD", { code: true, digits: { min: 0, max: 3 } });
}

/** Where a Bedrock model is called: its inference profile, or the model in Sydney. */
const ROUTE_LABELS: Record<NonNullable<Role["route"]>["profile"], string> = {
  Australian: "Australian profile",
  Sydney: "Sydney",
  US: "US profile",
};

const SOURCE_LABELS: Record<Role["source"], string> = {
  shipped: "Default",
  deploy: "Deploy config",
  admin: "Set here",
};

/** Providers whose models are not in the catalogue: the model is typed with its capabilities. */
const FREE_TEXT_PROVIDERS = new Set<ProviderId>(["openai-compatible"]);
const OTHER_MODEL = "__other__";
const NO_FALLBACK = "__none__";

function contextLabel(tokens: number): string {
  if (tokens >= 1_000_000) return `${Math.round(tokens / 100_000) / 10}M context`;
  return `${Math.round(tokens / 1000)}K context`;
}

/** What a provider charged, in US dollars whatever the business takes. */
function money(n: number): string {
  return formatMajor(n, "USD", { code: true, digits: { min: 2, max: 4 } });
}

function AiSettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title="AI"
      back={{ to: "/settings", label: "Settings" }}
      description="Which model each AI feature uses, providers, usage and search by meaning."
    >
      {isAdmin ? (
        <AiSettings />
      ) : (
        <p
          className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="note"
        >
          <LockIcon className="size-4" aria-hidden />
          Only admins can see and change AI settings.
        </p>
      )}
    </PageLayout>
  );
}

function AiSettings() {
  const settings = useOp("ai.settings", {});
  if (settings.isPending) return <Skeleton className="h-64 w-full" />;
  if (settings.isError || !settings.data) {
    return <FieldError>{errorMessage(settings.error)}</FieldError>;
  }
  const data = settings.data;
  return (
    <div className="grid gap-6">
      {!data.configured && (
        <p
          className="flex items-start gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="note"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            AI is not configured for this deployment: Amazon Bedrock is not on. <DocsLink />
          </span>
        </p>
      )}
      <RolesSection settings={data} />
      <ProvidersSection settings={data} />
      <JudgeSection />
      <CacheSection />
      <UsageCard />
      <SpeechUsageCard />
      <SemanticSearchCard search={data.semanticSearch} />
    </div>
  );
}

function DocsLink() {
  return (
    <a
      href={DOCS_URL}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 underline underline-offset-2"
    >
      In-app AI in the deployment guide
      <ExternalLinkIcon className="size-3" aria-hidden />
    </a>
  );
}

// --- Model roles -------------------------------------------------------------------------------

function CapabilityBadges({ capabilities }: { capabilities: Capabilities }) {
  const flags: [boolean, string][] = [
    [capabilities.toolUse, "Tools"],
    [capabilities.jsonSchema, "JSON schema"],
    [!capabilities.jsonSchema && capabilities.jsonObject === true, "JSON mode"],
    [capabilities.vision, "Vision"],
    [capabilities.embedding, "Embeddings"],
    [capabilities.streamingAudioIn === true, "Streaming speech to text"],
    [capabilities.voicesOut === true, "Voices"],
    [capabilities.supportsSpeed === true, "Speed"],
  ];
  return (
    <span className="flex flex-wrap gap-1">
      {flags
        .filter(([on]) => on)
        .map(([, label]) => (
          <Badge key={label} variant="secondary" className="font-normal">
            {label}
          </Badge>
        ))}
      {capabilities.contextTokens > 0 && (
        <Badge variant="outline" className="font-normal">
          {contextLabel(capabilities.contextTokens)}
        </Badge>
      )}
      {capabilities.dimensions ? (
        <Badge variant="outline" className="font-normal">
          {capabilities.dimensions} dimensions
        </Badge>
      ) : null}
    </span>
  );
}

function RolesSection({ settings }: { settings: Settings }) {
  const [editing, setEditing] = useState<Role | null>(null);
  const providerLabel = (id: string) => settings.providers.find((p) => p.id === id)?.label ?? id;
  const modelLabel = (provider: string, model: string) =>
    settings.catalogue.find((m) => m.provider === provider && m.model === model)?.label ?? model;
  return (
    <section aria-labelledby="ai-roles" className="grid gap-3">
      <div className="grid gap-1">
        <h2 id="ai-roles" className="text-base font-semibold">
          Model roles
        </h2>
        <p className="text-sm text-muted-foreground">
          Each AI feature asks for a role, never a model. Choose the model behind each role; a model
          must have every capability its role needs.
        </p>
      </div>
      <div className="grid gap-3">
        {settings.roles.map((role) => (
          <RoleCard
            key={role.role}
            role={role}
            providerLabel={providerLabel}
            fallbackLabel={
              role.fallback
                ? `${modelLabel(role.fallback.provider, role.fallback.model)} (${providerLabel(role.fallback.provider)})`
                : null
            }
            onEdit={() => setEditing(role)}
          />
        ))}
      </div>
      {editing && (
        <EditRoleDialog
          key={editing.role}
          role={editing}
          settings={settings}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function RoleCard({
  role,
  providerLabel,
  fallbackLabel,
  onEdit,
}: {
  role: Role;
  providerLabel: (id: string) => string;
  fallbackLabel: string | null;
  onEdit: () => void;
}) {
  const test = useOpMutation("ai.testRole");
  const [result, setResult] = useState<TestResult | null>(null);
  const title = ROLE_TITLES[role.role] ?? role.role;

  async function runTest() {
    setResult(null);
    try {
      setResult(await test.mutateAsync({ role: role.role }));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card className="gap-3 py-4" data-testid={`ai-role-${role.role}`} aria-label={`${title} role`}>
      <CardHeader className="px-4">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          {title}
          <Badge variant="outline" className="font-normal" data-testid="role-source">
            {SOURCE_LABELS[role.source]}
          </Badge>
          {role.ready ? (
            <Badge variant="secondary" className="font-normal">
              Ready
            </Badge>
          ) : (
            <Badge variant="destructive" className="font-normal">
              Not ready
            </Badge>
          )}
        </CardTitle>
        <CardDescription>{role.requirements.description}</CardDescription>
        <CardAction className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void runTest()}
            disabled={test.isPending}
            aria-label={`Test the ${title} role`}
          >
            <PlayIcon />
            {test.isPending ? "Testing…" : "Test"}
          </Button>
          <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit the ${title} role`}>
            <PencilIcon />
            <span className="max-sm:sr-only">Edit</span>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-2 px-4 text-sm">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2" data-testid="role-model">
          <span className="font-medium">{role.label}</span>
          <span className="text-muted-foreground">{providerLabel(role.provider)}</span>
          {role.route && (
            <Badge variant="outline" className="font-normal" data-testid="role-route">
              {ROUTE_LABELS[role.route.profile]}
            </Badge>
          )}
          {role.label !== role.model && (
            <code className="min-w-0 truncate text-xs text-muted-foreground">{role.model}</code>
          )}
        </div>
        <CapabilityBadges capabilities={role.capabilities} />
        {role.kind === "text" ? (
          <p className="text-muted-foreground" data-testid="role-params">
            Fallback: {fallbackLabel ?? "none"}
            {" · "}
            {role.params.maxTokens.toLocaleString()} tokens max · temperature{" "}
            {role.params.temperature} · {thinkingLabel(role.params.thinking)}
          </p>
        ) : role.kind === "embedding" ? (
          <p className="text-muted-foreground">Fallback: {fallbackLabel ?? "none"}</p>
        ) : null}
        {role.pricing && (
          <p className="text-xs text-muted-foreground" data-testid="role-pricing">
            Per million tokens: {perMillion(role.pricing.input)} in
            {role.pricing.cacheKnown ? `, ${perMillion(role.pricing.cachedInput)} cached` : ""},{" "}
            {perMillion(role.pricing.output)} out
          </p>
        )}
        {!role.ready &&
          role.notReadyReason &&
          (role.kind === "speech" ? (
            // Voice is optional: off until its key is set, not a fault.
            <p className="text-muted-foreground" data-testid="role-not-ready">
              Voice is off until the {providerLabel(role.provider)} key is set.
            </p>
          ) : (
            <FieldError data-testid="role-not-ready">{role.notReadyReason}</FieldError>
          ))}
        {role.warnings.map((warning) => (
          <p
            key={warning}
            className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400"
            role="note"
            data-testid="role-warning"
          >
            <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0">{warning}</span>
          </p>
        ))}
        {role.ignored.map((layer) => (
          <p key={layer.layer} className="text-xs text-amber-700 dark:text-amber-400">
            Ignored the {layer.layer} setting: {layer.problems.join("; ")}
          </p>
        ))}
        {result && (
          <p
            className={
              result.ok
                ? "flex items-start gap-1.5 text-emerald-700 dark:text-emerald-400"
                : "flex items-start gap-1.5 text-destructive"
            }
            role="status"
            data-testid="role-test-result"
            data-ok={result.ok}
          >
            {result.ok ? (
              <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <span className="min-w-0 break-words">
              {result.ok
                ? `OK in ${result.ms} ms · ${result.model ?? "unknown model"}`
                : `Failed: ${result.error ?? "no answer"}`}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const CUSTOM_DEFAULT: Capabilities = {
  chat: true,
  toolUse: false,
  jsonSchema: false,
  jsonObject: false,
  vision: false,
  embedding: false,
  contextTokens: 32_000,
};

function EditRoleDialog({
  role,
  settings,
  onClose,
}: {
  role: Role;
  settings: Settings;
  onClose: () => void;
}) {
  const update = useOpMutation("ai.updateRole", { invalidates: ["ai."] });
  const test = useOpMutation("ai.testRole");
  const title = ROLE_TITLES[role.role] ?? role.role;
  const [provider, setProvider] = useState<ProviderId>(role.provider);
  const listed = (p: ProviderId) => settings.catalogue.filter((m) => m.provider === p);
  const inCatalogue = listed(role.provider).some((m) => m.model === role.model);
  const [model, setModel] = useState<string>(inCatalogue ? role.model : OTHER_MODEL);
  const [customModel, setCustomModel] = useState(inCatalogue ? "" : role.model);
  const [caps, setCaps] = useState<Capabilities>(
    inCatalogue ? { ...CUSTOM_DEFAULT, embedding: role.requirements.embedding } : role.capabilities,
  );
  const [fallback, setFallback] = useState<string>(
    role.fallback ? `${role.fallback.provider}|${role.fallback.model}` : NO_FALLBACK,
  );
  const [maxTokens, setMaxTokens] = useState(String(role.params.maxTokens));
  const [temperature, setTemperature] = useState(String(role.params.temperature));
  const [thinking, setThinking] = useState(thinkingValue(role.params.thinking));
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const textRole = role.kind === "text";

  const models = listed(provider);
  const freeText =
    FREE_TEXT_PROVIDERS.has(provider) || models.length === 0 || model === OTHER_MODEL;
  const chosenModel = freeText ? customModel.trim() : model;
  const fallbackOptions = settings.catalogue.map((m) => ({
    value: `${m.provider}|${m.model}`,
    label: `${m.label} (${settings.providers.find((p) => p.id === m.provider)?.label ?? m.provider})`,
  }));
  if (fallback !== NO_FALLBACK && !fallbackOptions.some((o) => o.value === fallback)) {
    fallbackOptions.push({ value: fallback, label: fallback.split("|")[1] ?? fallback });
  }

  function onProvider(next: string) {
    const id = next as ProviderId;
    setProvider(id);
    const first = listed(id)[0];
    setModel(first && !FREE_TEXT_PROVIDERS.has(id) ? first.model : OTHER_MODEL);
    setError(null);
    setTestResult(null);
  }

  function target() {
    return {
      provider,
      model: chosenModel,
      ...(freeText ? { capabilities: { ...caps, chat: !caps.embedding } } : {}),
    };
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!chosenModel) {
      setError("Choose or type a model");
      return;
    }
    const [fbProvider, ...fbModel] = fallback.split("|");
    const tokens = Number.parseInt(maxTokens, 10);
    const temp = Number.parseFloat(temperature);
    if (textRole && (!Number.isFinite(tokens) || tokens < 16 || tokens > 32_000)) {
      setError("Max output tokens must be between 16 and 32,000");
      return;
    }
    if (textRole && (!Number.isFinite(temp) || temp < 0 || temp > 2)) {
      setError("Temperature must be between 0 and 2");
      return;
    }
    const chosenThinking = thinkingFrom(thinking);
    try {
      await update.mutateAsync({
        role: role.role,
        ...target(),
        ...(textRole
          ? {
              params: {
                maxTokens: tokens,
                temperature: temp,
                ...(chosenThinking !== undefined ? { thinking: chosenThinking } : {}),
              },
            }
          : {}),
        fallback:
          fallback === NO_FALLBACK
            ? null
            : { provider: fbProvider as ProviderId, model: fbModel.join("|") },
      });
      toast.success(`The ${title} role now uses ${chosenModel}`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function reset() {
    setError(null);
    try {
      await update.mutateAsync({ role: role.role, reset: true });
      toast.success(`The ${title} role is back to its default`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function tryIt() {
    setTestResult(null);
    if (!chosenModel) return;
    try {
      setTestResult(await test.mutateAsync({ role: role.role, target: target() }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={(e) => void save(e)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Edit the {title} role</DialogTitle>
            <DialogDescription>{role.requirements.description}</DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Needs:{" "}
            {[
              role.requirements.toolUse && "tool use",
              role.requirements.jsonSchema
                ? "JSON schema output"
                : role.requirements.json && "JSON output",
              role.requirements.vision && "vision",
              role.requirements.embedding && "embeddings",
              role.requirements.streamingAudioIn && "streaming speech to text",
              role.requirements.voicesOut && "voices",
              role.requirements.minContextTokens > 0 &&
                `${contextLabel(role.requirements.minContextTokens)} or more`,
            ]
              .filter(Boolean)
              .join(", ")}
            .
          </p>
          <Field className="grid gap-2">
            <FieldLabel htmlFor="ai-provider">Provider</FieldLabel>
            <Select value={provider} onValueChange={onProvider}>
              <SelectTrigger id="ai-provider" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {settings.providers.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                    {!p.ready ? " (not set up)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {!FREE_TEXT_PROVIDERS.has(provider) && models.length > 0 && (
            <Field className="grid gap-2">
              <FieldLabel htmlFor="ai-model">Model</FieldLabel>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger id="ai-model" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {models.map((m) => (
                    <SelectItem key={m.model} value={m.model}>
                      {m.label}
                    </SelectItem>
                  ))}
                  <SelectItem value={OTHER_MODEL}>Other model…</SelectItem>
                </SelectContent>
              </Select>
              {model !== OTHER_MODEL && (
                <CapabilityBadges
                  capabilities={
                    models.find((m) => m.model === model)?.capabilities ?? role.capabilities
                  }
                />
              )}
            </Field>
          )}
          {freeText && (
            <fieldset className="grid gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">Model and its capabilities</legend>
              <Field className="grid gap-2">
                <FieldLabel htmlFor="ai-custom-model">Model id</FieldLabel>
                <Input
                  id="ai-custom-model"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder="e.g. my-model-v2"
                  autoComplete="off"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["toolUse", "Tool use"],
                    ["jsonSchema", "JSON schema"],
                    ["jsonObject", "JSON mode"],
                    ["vision", "Vision"],
                    ["embedding", "Embeddings"],
                  ] as const
                ).map(([key, label]) => (
                  <FieldLabel key={key} className="flex items-center gap-2 font-normal">
                    <Checkbox
                      checked={caps[key] === true}
                      onCheckedChange={(checked) =>
                        setCaps((c) => ({ ...c, [key]: checked === true }))
                      }
                    />
                    {label}
                  </FieldLabel>
                ))}
              </div>
              <Field className="grid gap-2">
                <FieldLabel htmlFor="ai-context">Context window (tokens)</FieldLabel>
                <Input
                  id="ai-context"
                  type="number"
                  min={1}
                  value={caps.contextTokens}
                  onChange={(e) =>
                    setCaps((c) => ({ ...c, contextTokens: Number(e.target.value) || 1 }))
                  }
                />
              </Field>
            </fieldset>
          )}
          {textRole && (
            <fieldset className="grid gap-3 rounded-md border p-3" data-testid="role-settings">
              <legend className="px-1 text-sm font-medium">Settings</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field className="grid gap-2">
                  <FieldLabel htmlFor="ai-max-tokens">Max output tokens</FieldLabel>
                  <Input
                    id="ai-max-tokens"
                    type="number"
                    min={16}
                    max={32000}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(e.target.value)}
                  />
                </Field>
                <Field className="grid gap-2">
                  <FieldLabel htmlFor="ai-temperature">Temperature</FieldLabel>
                  <Input
                    id="ai-temperature"
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value)}
                  />
                </Field>
              </div>
              <Field className="grid gap-2">
                <FieldLabel htmlFor="ai-thinking">Thinking</FieldLabel>
                <Select value={thinking} onValueChange={setThinking}>
                  <SelectTrigger id="ai-thinking" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {THINKING_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  For models that reason before answering. Thinking counts against max output
                  tokens. Models without a switch ignore it.
                </p>
              </Field>
            </fieldset>
          )}
          <Field className="grid gap-2">
            <FieldLabel htmlFor="ai-fallback">Fallback</FieldLabel>
            <Select value={fallback} onValueChange={setFallback}>
              <SelectTrigger id="ai-fallback" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_FALLBACK}>No fallback</SelectItem>
                {fallbackOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Used when the model fails or its provider is down.
            </p>
          </Field>
          {testResult && (
            <p
              className={
                testResult.ok
                  ? "text-sm text-emerald-700 dark:text-emerald-400"
                  : "text-sm text-destructive"
              }
              role="status"
            >
              {testResult.ok
                ? `OK in ${testResult.ms} ms · ${testResult.model ?? ""}`
                : `Failed: ${testResult.error ?? "no answer"}`}
            </p>
          )}
          {error && <FieldError data-testid="role-edit-error">{error}</FieldError>}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={() => void reset()}
              disabled={update.isPending || role.source !== "admin"}
            >
              Reset to default
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => void tryIt()}
                disabled={test.isPending || !chosenModel}
              >
                {test.isPending ? "Testing…" : "Test"}
              </Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --- Providers -------------------------------------------------------------------------------

function ProvidersSection({ settings }: { settings: Settings }) {
  return (
    <Card data-testid="ai-providers">
      <CardHeader>
        <CardTitle>Providers</CardTitle>
        <CardDescription>
          Amazon Bedrock needs no key. Another provider needs a key that the operator sets as a
          secret. Keys are never set or shown here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-md border" aria-label="Providers">
          {settings.providers.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm"
              data-testid={`ai-provider-${p.id}`}
            >
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {p.label}
                  {p.ready ? (
                    <Badge variant="secondary" className="font-normal">
                      {p.keySource === "secret" && <KeyRoundIcon aria-hidden />}
                      {p.keySource === "secret" ? "Key set" : "Ready"}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="font-normal text-muted-foreground">
                      {p.needsKey ? "No key" : "Off"}
                    </Badge>
                  )}
                </span>
                {!p.ready && p.reason && (
                  <span className="text-xs text-muted-foreground">{p.reason}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// --- Usage and semantic search -----------------------------------------------------------------

/** Voice's usage: counted by us (ADR 0349). */
function SpeechUsageCard() {
  const usage = useOp("ai.usage", { days: 7 }, { staleTime: 5 * 60_000 });
  const speech = usage.data?.speech ?? [];
  if (!speech.length) return null;
  const minutes = speech.reduce((n, row) => n + row.audioSeconds, 0) / 60;
  const characters = speech.reduce((n, row) => n + row.characters, 0);
  return (
    <Card data-testid="ai-speech-usage">
      <CardHeader>
        <CardTitle>Speech usage</CardTitle>
        <CardDescription>
          Last 7 days: {minutes.toFixed(1)} minutes of audio transcribed and{" "}
          {characters.toLocaleString()} characters spoken.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

/** Usage and spend per role, from the host's own count, priced from the model catalogue. */
function UsageCard() {
  const usage = useOp("ai.usage", { days: 7 }, { staleTime: 5 * 60_000 });
  const data = usage.data;
  return (
    <Card data-testid="ai-usage">
      <CardHeader>
        <CardTitle>Usage and spend</CardTitle>
        <CardDescription>Requests, tokens and cost per role over the last 7 days.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {usage.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : usage.isError || !data ? (
          <FieldError>{errorMessage(usage.error)}</FieldError>
        ) : data.roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">No AI requests in the last 7 days.</p>
        ) : (
          <>
            <Table aria-label="Usage per role">
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Requests</TableHead>
                  <TableHead className="text-right">Tokens in</TableHead>
                  <TableHead className="text-right">Tokens out</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.roles.map((r) => (
                  <TableRow key={r.role}>
                    <TableCell>{ROLE_TITLES[r.role] ?? r.role}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.requests.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.tokensIn.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.tokensOut.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(r.cost)}
                      {r.unpriced ? " + unpriced" : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data.roles.some((r) => r.unpriced) && (
              <p className="text-xs text-muted-foreground">
                Unpriced: tokens of a model with no price in the catalogue yet.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SemanticSearchCard({ search }: { search: Settings["semanticSearch"] }) {
  return (
    <Card data-testid="ai-semantic-search">
      <CardHeader>
        <CardTitle>Search by meaning</CardTitle>
        <CardDescription>
          Records are embedded after each change, so search and Similar records find them by
          meaning.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {search.configured ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Embedded</dt>
            <dd className="text-right tabular-nums">{search.embedded.toLocaleString()}</dd>
            <dt className="text-muted-foreground">Waiting to embed</dt>
            <dd className="text-right tabular-nums">{search.queued.toLocaleString()}</dd>
            <dt className="text-muted-foreground">Dimensions</dt>
            <dd className="text-right tabular-nums">{search.dimensions ?? "default"}</dd>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            Not configured: the Embeddings role has no model. Search uses words only until then.{" "}
            <DocsLink />
          </p>
        )}
      </CardContent>
    </Card>
  );
}
