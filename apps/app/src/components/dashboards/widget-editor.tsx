// The widget editor (ADR 0059): "Describe a widget" (a prompt → the build model role → a
// validated, previewed widget) and the manual editor (type, title, SQL with a schema sidebar,
// column mapping, options, click-through), both previewing through widget.preview before the
// widget is saved to the dashboard.
import {
  type DashboardFilter,
  WIDGET_TYPES,
  type WidgetSpec,
  type WidgetType,
} from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { Textarea } from "@composable-os/ui/components/textarea";
import { SparklesIcon } from "lucide-react";
import { useId, useState } from "react";
import { useAiOn } from "#/lib/ai";
import { callOp } from "#/lib/operations";
import { errorMessage } from "#/lib/query";
import { useSchemaObjects } from "#/lib/schema";
import type { FilterValues } from "./dashboard-view.tsx";
import { WidgetBody } from "./widget-renderers.tsx";

type Preview = Awaited<ReturnType<typeof callOp<"widget.preview">>>;

const TYPE_LABELS: Record<WidgetType, string> = {
  kpi: "KPI",
  bar: "Bar / column",
  line: "Line / area",
  donut: "Donut / pie",
  funnel: "Funnel",
  table: "Table (top N)",
  leaderboard: "Leaderboard",
  markdown: "Markdown text",
};
const NONE = "__none__";

export function newWidget(): WidgetSpec {
  return {
    id: `w-${Math.random().toString(36).slice(2, 8)}`,
    type: "kpi",
    title: "New widget",
    sql: "SELECT COUNT(*) AS value FROM rec_person",
    mapping: { value: "value" },
    options: {},
    layout: { w: 4, h: 2 },
  };
}

export function WidgetEditor({
  open,
  initial,
  filters,
  values,
  onCancel,
  onSave,
}: {
  open: boolean;
  initial: WidgetSpec;
  filters: DashboardFilter[];
  values: FilterValues;
  onCancel: () => void;
  onSave: (widget: WidgetSpec) => void;
}) {
  const aiOn = useAiOn();
  const [widget, setWidget] = useState<WidgetSpec>(initial);
  const [tab, setTab] = useState<"describe" | "manual">("manual");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [clickThrough, setClickThrough] = useState(
    initial.clickThrough ? JSON.stringify(initial.clickThrough, null, 2) : "",
  );

  const set = (patch: Partial<WidgetSpec>) => {
    setWidget((w) => ({ ...w, ...patch }));
    setPreview(null);
  };
  const setMapping = (key: keyof WidgetSpec["mapping"], value: string | undefined) =>
    set({ mapping: { ...widget.mapping, [key]: value } });

  function withClickThrough(): WidgetSpec | null {
    if (!clickThrough.trim()) return { ...widget, clickThrough: null };
    try {
      return { ...widget, clickThrough: JSON.parse(clickThrough) };
    } catch {
      setError("The click-through is not valid JSON");
      return null;
    }
  }

  async function runPreview(spec: WidgetSpec | null = withClickThrough()) {
    if (!spec) return null;
    setBusy(true);
    setError(null);
    try {
      const result = await callOp("widget.preview", {
        widget: spec,
        dashboardFilters: filters,
        filters: values,
      });
      setPreview(result);
      return result;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function describeWidget() {
    setBusy(true);
    setError(null);
    setAiMessage(null);
    try {
      const result = await callOp("widget.describe", {
        prompt,
        dashboardFilters: filters,
        filters: values,
      });
      if (result.status === "unavailable") {
        setAiMessage(result.message);
        return;
      }
      if (result.status === "invalid") {
        setAiMessage(`The model's widget did not pass the checks: ${result.message}`);
      }
      if (!result.widget) return;
      if (result.status === "invalid") setTab("manual");
      // The described widget replaces the old one whole: its click-through and its preview too.
      const next = { ...result.widget, layout: widget.layout };
      setWidget(next);
      setClickThrough(next.clickThrough ? JSON.stringify(next.clickThrough, null, 2) : "");
      setPreview(result.status === "invalid" ? null : result.preview);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const formId = useId();

  async function save() {
    // Its title is on the other tab: go there, where it is asked for.
    if (!widget.title.trim()) return setTab("manual");
    const spec = withClickThrough();
    if (!spec) return;
    if (spec.type !== "markdown" && !(await runPreview(spec))) return;
    onSave(spec);
  }

  const columns = preview?.columns ?? [];
  const mappingKeys: (keyof WidgetSpec["mapping"])[] =
    widget.type === "kpi"
      ? ["value"]
      : widget.type === "bar" || widget.type === "line"
        ? ["x", "y", "series"]
        : widget.type === "table"
          ? []
          : widget.type === "markdown"
            ? []
            : ["label", "value"];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent
        className="max-h-[92vh] overflow-y-auto sm:max-w-5xl"
        data-testid="widget-editor"
      >
        <DialogHeader>
          <DialogTitle>
            {initial.title === "New widget" ? "Add a widget" : `Edit ${initial.title}`}
          </DialogTitle>
          <DialogDescription>
            {aiOn
              ? "Describe the chart you want, or write read-only SQL over the rec_* views yourself."
              : "Write read-only SQL over the rec_* views."}
          </DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          {aiOn && (
            <TabsList>
              <TabsTrigger value="describe">
                <SparklesIcon />
                Describe a widget
              </TabsTrigger>
              <TabsTrigger value="manual">Manual</TabsTrigger>
            </TabsList>
          )}
          <TabsContent value="describe" className="grid gap-3 pt-3">
            <Form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void describeWidget();
              }}
            >
              <Field
                className="grid gap-3"
                need="required"
                missing="Say what the widget should show"
                empty={prompt.trim().length < 3}
              >
                <FieldLabel htmlFor="widget-prompt">What should it show?</FieldLabel>
                <Textarea
                  id="widget-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. a bar chart of tasks by status"
                  rows={3}
                />
              </Field>
              <Button
                type="submit"
                className="justify-self-start"
                disabled={busy}
                data-testid="describe-widget"
              >
                <SparklesIcon />
                {busy ? "Building…" : "Build widget"}
              </Button>
            </Form>
            {aiMessage && (
              <p
                className="rounded-md border p-3 text-sm text-muted-foreground"
                role="status"
                data-testid="describe-message"
              >
                {aiMessage}
              </p>
            )}
            {preview && tab === "describe" && (
              <div className="grid gap-2">
                <p className="text-sm">
                  <span className="font-medium">{widget.title}</span>{" "}
                  <span className="text-muted-foreground">({TYPE_LABELS[widget.type]})</span>
                </p>
                <div className="h-56 rounded-lg border p-3" data-testid="widget-preview">
                  <WidgetBody widget={widget} data={{ ...preview, previous: preview.previous }} />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => setTab("manual")}
                >
                  Edit it by hand
                </Button>
              </div>
            )}
          </TabsContent>
          <TabsContent
            value="manual"
            className="grid gap-4 pt-3 lg:grid-cols-[minmax(0,1fr)_16rem]"
          >
            <Form
              id={formId}
              className="grid content-start gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field className="grid gap-1.5" need="required" missing="Add a title">
                  <FieldLabel htmlFor="widget-title">Title</FieldLabel>
                  <Input
                    id="widget-title"
                    value={widget.title}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                </Field>
                <Field className="grid gap-1.5">
                  <FieldLabel>Type</FieldLabel>
                  <Select
                    value={widget.type}
                    onValueChange={(type) => set({ type: type as WidgetType })}
                  >
                    <SelectTrigger aria-label="Widget type" data-testid="widget-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WIDGET_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              {widget.type === "markdown" ? (
                <Field className="grid gap-1.5">
                  <FieldLabel htmlFor="widget-markdown">Text (Markdown)</FieldLabel>
                  <Textarea
                    id="widget-markdown"
                    rows={6}
                    value={widget.markdown ?? ""}
                    onChange={(e) => set({ markdown: e.target.value, sql: null })}
                  />
                </Field>
              ) : (
                <Field className="grid gap-1.5">
                  <FieldLabel htmlFor="widget-sql">SQL</FieldLabel>
                  <Textarea
                    id="widget-sql"
                    rows={8}
                    className="font-mono text-xs"
                    value={widget.sql ?? ""}
                    onChange={(e) => set({ sql: e.target.value })}
                    spellCheck={false}
                  />
                  <p className="text-xs text-muted-foreground">
                    Parameters:{" "}
                    {[
                      ":now",
                      ":today",
                      ":me",
                      ...filters.flatMap((f) =>
                        f.type === "dateRange" ? [`:${f.id}_from`, `:${f.id}_to`] : [`:${f.id}`],
                      ),
                    ].join(", ")}
                  </p>
                </Field>
              )}
              {widget.type !== "markdown" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {mappingKeys.map((key) => (
                    <Field key={key} className="grid gap-1.5">
                      <FieldLabel className="capitalize">{key}</FieldLabel>
                      <Select
                        value={(widget.mapping[key] as string | undefined) ?? NONE}
                        onValueChange={(v) => setMapping(key, v === NONE ? undefined : v)}
                      >
                        <SelectTrigger size="sm" aria-label={`${key} column`}>
                          <SelectValue placeholder="Preview to pick" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>Automatic</SelectItem>
                          {[
                            ...new Set([
                              ...columns,
                              ...((widget.mapping[key] as string | undefined)
                                ? [widget.mapping[key] as string]
                                : []),
                            ]),
                          ].map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  ))}
                  {widget.type === "bar" && (
                    <FieldLabel className="flex items-center gap-2 font-normal">
                      <Checkbox
                        checked={widget.options.orientation === "horizontal"}
                        onCheckedChange={(c) =>
                          set({
                            options: {
                              ...widget.options,
                              orientation: c === true ? "horizontal" : "vertical",
                            },
                          })
                        }
                      />
                      Horizontal bars
                    </FieldLabel>
                  )}
                  {widget.type === "line" && (
                    <FieldLabel className="flex items-center gap-2 font-normal">
                      <Checkbox
                        checked={Boolean(widget.options.area)}
                        onCheckedChange={(c) =>
                          set({ options: { ...widget.options, area: c === true } })
                        }
                      />
                      Area
                    </FieldLabel>
                  )}
                  {widget.type === "donut" && (
                    <FieldLabel className="flex items-center gap-2 font-normal">
                      <Checkbox
                        checked={Boolean(widget.options.pie)}
                        onCheckedChange={(c) =>
                          set({ options: { ...widget.options, pie: c === true } })
                        }
                      />
                      Full pie
                    </FieldLabel>
                  )}
                  {(widget.type === "table" || widget.type === "leaderboard") && (
                    <Field className="grid gap-1.5">
                      <FieldLabel htmlFor="widget-limit">Top N</FieldLabel>
                      <Input
                        id="widget-limit"
                        type="number"
                        min={1}
                        max={100}
                        value={widget.options.limit ?? 10}
                        onChange={(e) =>
                          set({
                            options: { ...widget.options, limit: Number(e.target.value) || 10 },
                          })
                        }
                      />
                    </Field>
                  )}
                </div>
              )}
              {widget.type !== "markdown" && (
                <details className="grid gap-1.5">
                  <summary className="cursor-pointer text-sm">Click-through (advanced)</summary>
                  <Textarea
                    rows={5}
                    className="mt-2 font-mono text-xs"
                    value={clickThrough}
                    onChange={(e) => setClickThrough(e.target.value)}
                    placeholder={
                      '{ "object": "task", "filter": { "field": "status", "op": "eq", "value": { "$row": "label" } } }'
                    }
                    aria-label="Click-through JSON"
                  />
                </details>
              )}
              {error && <FieldError data-testid="widget-error">{error}</FieldError>}
              {preview && (
                <div className="h-56 rounded-lg border p-3" data-testid="widget-preview">
                  <WidgetBody widget={widget} data={{ ...preview, previous: preview.previous }} />
                </div>
              )}
            </Form>
            <SchemaSidebar />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {widget.type !== "markdown" && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void runPreview()}
              data-testid="preview-widget"
            >
              Preview
            </Button>
          )}
          <Button
            disabled={busy}
            // The form is only drawn on the Manual tab.
            {...(tab === "manual"
              ? { type: "submit" as const, form: formId }
              : { type: "button" as const, onClick: () => void save() })}
            data-testid="save-widget"
          >
            Save widget
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The rec_* views and their columns, for writing SQL. */
function SchemaSidebar() {
  const schema = useSchemaObjects();
  return (
    <aside
      className="max-h-[28rem] overflow-y-auto rounded-lg border p-3 text-xs"
      aria-label="Schema"
    >
      <p className="mb-2 font-medium">Views</p>
      {(schema.data?.objects ?? []).map((object) => (
        <details key={object.name} className="mb-1">
          <summary className="cursor-pointer font-mono">{object.view}</summary>
          <ul className="mt-1 grid gap-0.5 pl-3 text-muted-foreground">
            {object.fields
              .filter((f) => !f.multi)
              .map((f) => (
                <li key={f.name} className="font-mono">
                  {f.name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`).replace(/^[a-z]+\./, "")}{" "}
                  <span className="font-sans">({f.fieldType ?? f.type})</span>
                </li>
              ))}
          </ul>
        </details>
      ))}
      <p className="mt-2 text-muted-foreground">
        Also: rec_user, rec_affiliation, rec_activity_link, rec_task_link, rec_record_tag.
      </p>
    </aside>
  );
}
