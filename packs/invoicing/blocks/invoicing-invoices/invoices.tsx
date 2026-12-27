// The Invoices screen (stage 35 step 10), for staff: what is to send, unpaid and paid, one invoice
// open as its sheet beside the list (on a phone the open invoice is the page, with a way back),
// "Send invoice to …" on a draft and "Record a payment" on one that is owed.
//
// It follows the mockups in .kim/mockups/quotes-and-invoices (final-invoice-to-send): a queue
// grouped by what holds each invoice up, and the sheet a customer gets. Every number on it is the
// host's. A write the viewer may not make is refused by the host, and the screen says so.
import {
  amountDue,
  canRecordPayment,
  dayLabel,
  type InvoiceRow,
  type InvoiceSheet,
  type InvoicingHooks,
  isOverdue,
  lineDetail,
  minorFrom,
  money,
  PAID_BY,
  PAID_BY_LABELS,
  type PaidBy,
  refusalWords,
  rowLine,
  rowTitle,
  sentWords,
  TAB_LABELS,
  type Tab,
  todayIn,
  typedFrom,
} from "@composable-os/pack-invoicing/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageBackMark } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { MoneyLine, Paper, PaperHead, PaperText } from "../ui-paper/paper.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../ui-sheet/sheet.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";

/** The reads and the payment are every viewer's to try; `useSend` is there once the host sends. */
export type InvoicesHooks = Pick<
  InvoicingHooks,
  "useInvoices" | "useInvoice" | "useIssue" | "useRecordPayment"
> &
  Partial<Pick<InvoicingHooks, "useSend">>;

const TAB_ORDER: readonly Tab[] = ["toSend", "unpaid", "paid"];

const EMPTY: Record<Tab, string> = {
  toSend: "No invoices to send.",
  unpaid: "No unpaid invoices.",
  paid: "No paid invoices yet.",
};

interface Group {
  key: string;
  label: string;
  tone: "plain" | "attention";
  rows: InvoiceRow[];
}

/** A tab's rows grouped by what holds them up: overdue first on Unpaid, one group elsewhere. */
function groupsOf(tab: Tab, rows: readonly InvoiceRow[], today: string): Group[] {
  if (tab !== "unpaid") {
    const label = tab === "toSend" ? "Invoices ready to send" : "Paid invoices";
    return rows.length ? [{ key: tab, label, tone: "plain", rows: [...rows] }] : [];
  }
  const overdue = rows.filter((r) => isOverdue(r, today));
  const waiting = rows.filter((r) => !isOverdue(r, today));
  return [
    { key: "overdue", label: "Overdue", tone: "attention" as const, rows: overdue },
    { key: "waiting", label: "Not due yet", tone: "plain" as const, rows: waiting },
  ].filter((g) => g.rows.length);
}

export function Invoices({
  invoicing,
  locale = "en-AU",
  today = todayIn(),
}: {
  invoicing: InvoicesHooks;
  locale?: string;
  /** Today's date, for grouping what is overdue. The browser's by default; the host decides. */
  today?: string;
}) {
  const [tab, setTab] = useState<Tab>("toSend");
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const answer = invoicing.useInvoices(tab);
  const rows = answer.data?.items ?? [];
  const groups = groupsOf(tab, rows, today);
  // On a wide window the first invoice is open, as the mockup draws it; a phone starts at the list.
  const first = rows[0]?.id ?? null;
  const shown = open && rows.some((r) => r.id === open) ? open : null;
  return (
    <section className="grid gap-4 px-4 py-4 sm:px-6" aria-label="Invoices">
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as Tab);
          setOpen(null);
          setSaid(null);
        }}
      >
        <TabsList aria-label="Which invoices">
          {TAB_ORDER.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {said ? (
        <p role="status" className="text-sm text-foreground" data-said>
          {said}
        </p>
      ) : null}
      {answer.isPending ? <PageSkeleton shape="table" label="invoices" /> : null}
      {answer.error ? <FieldError data-refusal>{refusalWords(answer.error)}</FieldError> : null}
      {answer.data && !rows.length ? <EmptyState data-empty={tab} title={EMPTY[tab]} /> : null}
      {rows.length ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className={shown ? "grid gap-6 max-md:hidden" : "grid gap-6"} data-invoice-list>
            {groups.map((group) => (
              <QueueGroup
                key={group.key}
                className="self-stretch"
                tone={group.tone}
                label={group.label}
                count={group.rows.length}
                rows={group.rows.map((row, n) => (
                  <Pressable
                    key={row.id}
                    className="w-full text-left"
                    press={{
                      "aria-current": (shown ?? first) === row.id ? "true" : undefined,
                      "data-invoice-row": row.id,
                      onClick: () => {
                        setOpen(row.id);
                        setSaid(null);
                      },
                    }}
                  >
                    <WorkRow
                      className="self-stretch"
                      state={(shown ?? first) === row.id ? "open" : "default"}
                      divider={n > 0}
                      title={rowTitle(row)}
                      line={rowLine(row, today, locale)}
                      hasAttention={false}
                      hasFact1={false}
                      hasFact2={false}
                      strongFact2
                      fact2={money(row.total, row.currency, locale)}
                      hasFact3={false}
                    />
                  </Pressable>
                ))}
              />
            ))}
            {answer.data?.nextCursor ? (
              <p className="text-xs text-muted-foreground">Only the first 50 are shown here.</p>
            ) : null}
          </div>
          <div className={shown ? "grid gap-3" : "grid gap-3 max-md:hidden"}>
            {shown ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-fit md:hidden"
                onClick={() => setOpen(null)}
              >
                <PageBackMark />
                {TAB_LABELS[tab]}
              </Button>
            ) : null}
            <OpenInvoice
              key={shown ?? first ?? ""}
              hooks={invoicing}
              id={shown ?? first}
              locale={locale}
              today={today}
              onDone={(words) => {
                setSaid(words);
                setOpen(null);
                void answer.refetch?.();
              }}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

function OpenInvoice({
  hooks,
  id,
  locale,
  today,
  onDone,
}: {
  hooks: InvoicesHooks;
  id: string | null;
  locale: string;
  today: string;
  onDone: (words: string) => void;
}) {
  const answer = hooks.useInvoice(id);
  const issue = hooks.useIssue();
  // A host that cannot send yet (before stage 35 step 7) has no such hook: the draft is issued.
  const send = hooks.useSend?.();
  const [paying, setPaying] = useState(false);
  const sheet = answer.data;
  if (answer.isPending) return <PageSkeleton shape="record" label="the invoice" />;
  if (answer.error) return <FieldError data-refusal>{refusalWords(answer.error)}</FieldError>;
  if (!sheet) return null;
  const who = sheet.billTo.name || "the customer";
  const busy = issue.isPending || !!send?.isPending;
  const failed = send?.error ?? issue.error;
  const sendIt = async () => {
    const input = { id: sheet.id, version: sheet.version };
    try {
      if (send) onDone(sentWords(sheet.billTo.name, (await send.mutateAsync(input)).email));
      else {
        const issued = await issue.mutateAsync(input);
        onDone(
          `Invoice ${issued.number ?? ""} is issued. Sending by email is not set up here yet.`,
        );
      }
    } catch {
      // The refusal is on screen (`failed`).
    }
  };
  return (
    <article
      className="grid gap-4 rounded-md border border-border bg-card p-4 sm:p-5"
      data-invoice={sheet.id}
      data-state={sheet.state}
    >
      <header className="grid gap-1">
        <h2 className="text-base font-semibold text-foreground">
          {sheet.number ? `Invoice ${sheet.number}` : `Invoice for ${who}`}
        </h2>
        {sheet.billTo.email ? (
          <p className="text-sm text-muted-foreground">Emailed to {sheet.billTo.email}</p>
        ) : null}
      </header>
      <InvoicePaper sheet={sheet} locale={locale} />
      {failed ? <FieldError data-refusal>{refusalWords(failed)}</FieldError> : null}
      <div className="flex flex-wrap justify-end gap-2 max-md:flex-col-reverse">
        {sheet.state === "draft" ? (
          <Button type="button" disabled={busy} onClick={() => void sendIt()}>
            {send ? `Send invoice to ${who}` : "Issue the invoice"}
          </Button>
        ) : null}
        {sheet.state !== "draft" && send && canRecordPayment(sheet) ? (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void sendIt()}>
            Send it again
          </Button>
        ) : null}
        {canRecordPayment(sheet) ? (
          <Button type="button" onClick={() => setPaying(true)}>
            Record a payment
          </Button>
        ) : null}
      </div>
      {paying ? (
        <RecordPayment
          hooks={hooks}
          sheet={sheet}
          locale={locale}
          today={today}
          onClose={() => setPaying(false)}
          onDone={onDone}
        />
      ) : null}
    </article>
  );
}

/** The invoice as the customer gets it: the same sheet the PDF prints. */
function InvoicePaper({ sheet, locale }: { sheet: InvoiceSheet; locale: string }) {
  const cash = (minor: number) => money(minor, sheet.currency, locale);
  const lines = sheet.lines.filter((l) => !l.deduction);
  const deductions = sheet.lines.filter((l) => l.deduction);
  const billTo = [sheet.billTo.name, sheet.billTo.address, sheet.billTo.taxNumber]
    .filter(Boolean)
    .join("\n");
  return (
    <Paper
      className="self-stretch"
      content={
        <>
          <PaperHead
            className="self-stretch"
            from={sheet.from.name ?? ""}
            fromLines={sheet.from.lines.join("\n")}
            title="Tax invoice"
            number={
              sheet.number
                ? `${sheet.number} · ${dayLabel(sheet.issuedOn, locale)}`
                : `Draft · ${dayLabel(sheet.createdAt.slice(0, 10), locale)}`
            }
          />
          <div className="grid gap-4 self-stretch sm:grid-cols-2">
            <div className="grid gap-0.5">
              <PaperText kind="muted" text="Bill to" />
              <PaperText className="whitespace-pre-line" text={billTo} />
            </div>
            {sheet.siteAddress ? (
              <div className="grid gap-0.5">
                <PaperText kind="muted" text="Site" />
                <PaperText className="whitespace-pre-line" text={sheet.siteAddress} />
              </div>
            ) : null}
            {sheet.title ? (
              <div className="grid gap-0.5">
                <PaperText kind="muted" text="For" />
                <PaperText text={sheet.title} />
              </div>
            ) : null}
          </div>
          <div className="grid self-stretch">
            {lines.map((line) => (
              <MoneyLine
                key={line.id}
                what={line.description}
                detail={lineDetail(line, sheet.currency, locale)}
                amount={cash(line.amount)}
              />
            ))}
            {sheet.amountsIncludeTax ? null : (
              <MoneyLine kind="subtotal" what="Subtotal" amount={cash(sheet.netTotal)} />
            )}
            {sheet.tax.map((rate) => (
              <MoneyLine
                key={rate.label}
                kind="subtotal"
                what={sheet.amountsIncludeTax ? `Includes ${rate.label}` : rate.label}
                amount={cash(rate.amount)}
              />
            ))}
            <MoneyLine kind="subtotal" what="Total" amount={cash(sheet.total)} />
            {deductions.map((line) => (
              <MoneyLine
                key={line.id}
                kind="subtotal"
                what={line.description}
                amount={cash(line.amount)}
              />
            ))}
            {sheet.money?.paid ? (
              <MoneyLine kind="subtotal" what="Paid" amount={cash(-sheet.money.paid)} />
            ) : null}
            {sheet.money?.credited ? (
              <MoneyLine kind="subtotal" what="Credited" amount={cash(-sheet.money.credited)} />
            ) : null}
            <MoneyLine kind="total" what="Amount due" amount={cash(amountDue(sheet))} />
          </div>
          {sheet.dueOn || sheet.bank.length || sheet.notes ? (
            <div className="grid gap-1 self-stretch">
              {sheet.dueOn ? (
                <PaperText kind="muted" text={`Due ${dayLabel(sheet.dueOn, locale)}`} />
              ) : null}
              {sheet.bank.map((b) => (
                <PaperText key={b.label} kind="muted" text={`${b.label}: ${b.value}`} />
              ))}
              {sheet.notes ? (
                <PaperText kind="muted" className="whitespace-pre-line" text={sheet.notes} />
              ) : null}
            </div>
          ) : null}
        </>
      }
    />
  );
}

function RecordPayment({
  hooks,
  sheet,
  locale,
  today,
  onClose,
  onDone,
}: {
  hooks: InvoicesHooks;
  sheet: InvoiceSheet;
  locale: string;
  today: string;
  onClose: () => void;
  onDone: (words: string) => void;
}) {
  const id = useId();
  const paying = hooks.useRecordPayment();
  const owed = amountDue(sheet);
  const [typed, setTyped] = useState(() => typedFrom(owed));
  const [kind, setKind] = useState<PaidBy>("transfer");
  const [receivedOn, setReceivedOn] = useState(today);
  const [reference, setReference] = useState("");
  const amount = minorFrom(typed);
  const tooMuch = amount !== null && amount > owed;
  const part = amount !== null && amount < owed;
  const cash = (minor: number) => money(minor, sheet.currency, locale);
  const problem = !typed.trim()
    ? null
    : amount === null
      ? "Type the amount received, such as 250.00."
      : tooMuch
        ? `That is more than the ${cash(owed)} owed.`
        : null;
  const save = async () => {
    if (amount === null || tooMuch) {
      // The field already says what is wrong with it.
      document.getElementById(`${id}-amount`)?.focus();
      return;
    }
    try {
      await paying.mutateAsync({
        invoiceId: sheet.id,
        amount,
        kind,
        receivedOn,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        version: sheet.version,
      });
      onDone(
        amount === owed
          ? `Invoice ${sheet.number ?? ""} is paid.`
          : `${cash(amount)} recorded on invoice ${sheet.number ?? ""}. ${cash(owed - amount)} is still owed.`,
      );
    } catch {
      // The refusal is on screen (its error).
    }
  };
  return (
    <Sheet open onOpenChange={(next) => (next ? undefined : onClose())}>
      <SheetContent side="right" size="default" showCloseButton>
        <SheetHeader>
          <SheetTitle>Record a payment</SheetTitle>
          <SheetDescription>
            {`Invoice ${sheet.number ?? ""} to ${sheet.billTo.name || "the customer"}. ${cash(owed)} is owed.`}
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          <Form
            id={`${id}-form`}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Field need="required" missing="Add the amount received">
              <FieldLabel htmlFor={`${id}-amount`}>Amount received</FieldLabel>
              <Input
                id={`${id}-amount`}
                inputMode="decimal"
                value={typed}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? `${id}-problem` : undefined}
                onChange={(event) => setTyped(event.target.value)}
              />
              {problem ? <FieldError id={`${id}-problem`}>{problem}</FieldError> : null}
              {part && !problem ? (
                <FieldDescription>
                  This is less than what is owed. The rest stays owed on the invoice.
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-kind`}>How it was paid</FieldLabel>
              <Select value={kind} onValueChange={(value) => setKind(value as PaidBy)}>
                <SelectTrigger id={`${id}-kind`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAID_BY.map((k) => (
                    <SelectItem key={k} value={k}>
                      {PAID_BY_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-day`}>Day received</FieldLabel>
              <Input
                id={`${id}-day`}
                type="date"
                max={today}
                value={receivedOn}
                onChange={(event) => event.target.value && setReceivedOn(event.target.value)}
              />
            </Field>
            <Field need="optional">
              <FieldLabel htmlFor={`${id}-reference`}>Reference</FieldLabel>
              <Input
                id={`${id}-reference`}
                value={reference}
                maxLength={200}
                onChange={(event) => setReference(event.target.value)}
              />
              <FieldDescription>A bank reference or a cheque number.</FieldDescription>
            </Field>
            {paying.error ? (
              <FieldError data-refusal>{refusalWords(paying.error)}</FieldError>
            ) : null}
          </Form>
        </SheetBody>
        <SheetFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} disabled={paying.isPending}>
            {amount !== null && !tooMuch ? `Record ${cash(amount)}` : "Record the payment"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
