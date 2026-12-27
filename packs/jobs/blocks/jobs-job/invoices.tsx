// The invoices about a job, newest first (stage 104 step 18): each with its state, when it is due
// and what it comes to, opening on the invoice's own page. Core keeps invoices; this only reads.
import type { ScreenLinks } from "@composable-os/client";
import { type JobsHooks, jobInvoiceOf } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";

/** The invoices section of a job's page. */
export function JobInvoices({
  jobs,
  jobId,
  links,
}: {
  jobs: Pick<JobsHooks, "useJobInvoices">;
  jobId: string;
  links?: ScreenLinks;
}) {
  const held = jobs.useJobInvoices(jobId);
  if (held.error) return <FieldError>We could not load the invoices.</FieldError>;
  if (!held.data) return <PageSkeleton inPage shape="table" label="the invoices" />;
  const invoices = held.data.items.map(jobInvoiceOf);
  if (!invoices.length) return <p className="text-sm text-muted-foreground">No invoices yet</p>;
  return (
    <div className="grid gap-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Invoice</TableHead>
            <TableHead scope="col">State</TableHead>
            <TableHead scope="col">Due</TableHead>
            <TableHead scope="col" className="text-right">
              Total
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell>
                {links ? (
                  <a
                    href={links.record("invoice", invoice.id)}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {invoice.name}
                  </a>
                ) : (
                  invoice.name
                )}
              </TableCell>
              <TableCell>{invoice.state}</TableCell>
              <TableCell>{invoice.due}</TableCell>
              <TableCell className="text-right tabular-nums">{invoice.total}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {held.data.nextCursor && (
        <p className="text-sm text-muted-foreground">
          These are the newest {invoices.length} invoices.
        </p>
      )}
    </div>
  );
}
