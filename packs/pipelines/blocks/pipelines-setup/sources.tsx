// The sources people arrive from (stage 103 step 5): each with whether staff add people from it
// or they arrive by themselves, how many came in the last 30 days and the step a new person from
// it starts on. Staff add the sources they pick from; the ones that arrive by themselves are the
// host's (a website form, a free trial booking).
import { type PipelinesHooks, refusalOf } from "@composable-os/pack-pipelines/client";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";

type Hooks = Pick<PipelinesHooks, "usePipelines" | "useSources" | "useSaveSource">;

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function Sources({
  pipelines,
  back,
  tabs,
}: {
  pipelines: Hooks;
  back?: ReactNode;
  tabs?: ReactNode;
}) {
  const sources = pipelines.useSources();
  const list = pipelines.usePipelines();
  const save = pipelines.useSaveSource();
  const [adding, setAdding] = useState(false);
  const formId = useId();
  const [name, setName] = useState("");
  const [refused, setRefused] = useState<string | null>(null);

  const items = sources.data?.items ?? [];
  const many = (list.data?.items.length ?? 0) > 1;
  const starts = (list.data?.items ?? []).flatMap((p) =>
    p.steps
      .filter((s) => s.type === "open")
      .map((s) => ({ id: s.id, label: many ? `${p.name}: ${s.name}` : s.name })),
  );

  async function write(input: { id?: string; name?: string; startStepId?: string | null }) {
    setRefused(null);
    try {
      await save.mutateAsync(input);
      await sources.refetch?.();
      return true;
    } catch (error) {
      setRefused(
        refusalOf(error)?.code === "conflict"
          ? "A source already has that name."
          : "That could not be saved. Try again soon.",
      );
      return false;
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Sources"
        count={
          <PageCount
            value={sources.data ? items.length : undefined}
            isPending={sources.isPending}
          />
        }
        back={back}
        tabs={tabs}
        actions={<Button onClick={() => setAdding(true)}>Add source</Button>}
      />
      <div className="grid gap-3 p-4 sm:p-6">
        {sources.isPending && <PageSkeleton shape="list" label="sources" />}
        {!sources.isPending && !sources.data && (
          <FieldError>The sources could not be loaded. Try again soon.</FieldError>
        )}
        {refused && !adding && <FieldError>{refused}</FieldError>}
        {items.length > 0 && (
          <Table data-cos="list:pipelines.sources">
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>How people arrive</TableHead>
                <TableHead>Last 30 days</TableHead>
                <TableHead>New people start on</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((source) => (
                <TableRow key={source.id}>
                  <TableCell className="font-medium">{source.name}</TableCell>
                  <TableCell>
                    {source.how === "itself" ? "Arrives by itself" : "Added by staff"}
                  </TableCell>
                  <TableCell>{people(source.thisMonth)}</TableCell>
                  <TableCell>
                    <Select
                      none="Not on a pipeline"
                      value={source.startStepId ?? ""}
                      disabled={save.isPending}
                      onValueChange={(stepId) =>
                        void write({ id: source.id, startStepId: stepId || null })
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-full min-w-40"
                        aria-label={`New people from ${source.name} start on`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {starts.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {adding && (
        <ItemSheet
          open
          onOpenChange={(open) => {
            if (open) return;
            setAdding(false);
            setRefused(null);
          }}
          title="Add source"
          footer={
            <Button type="submit" form={formId} disabled={save.isPending}>
              Add source
            </Button>
          }
        >
          <Form
            id={formId}
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await write({ name: name.trim() })) {
                setName("");
                setAdding(false);
              }
            }}
          >
            <Field need="required" missing="Add a name">
              <FieldLabel>Name</FieldLabel>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Open day, Flyer"
                autoComplete="off"
              />
            </Field>
            {refused && <FieldError>{refused}</FieldError>}
          </Form>
        </ItemSheet>
      )}
    </div>
  );
}
