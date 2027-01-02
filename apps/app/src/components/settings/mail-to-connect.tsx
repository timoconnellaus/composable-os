// The automatic emails with no address to go from (ADR 2511): connecting the business's address
// lets nothing use it (ADR 0170), so this says what isn't being sent and lets an admin say yes to
// all of it at once. Nothing here once every one has an address.
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Link } from "@tanstack/react-router";
import { MailWarningIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export interface Unconnected {
  id: string;
  label: string;
  extensionLabel: string;
}

/** "44 automatic emails aren't being sent" */
export const notSent = (n: number) =>
  n === 1 ? "1 automatic email isn't being sent" : `${n} automatic emails aren't being sent`;

/** The waiting emails under the area each belongs to, in the order they came. */
export function byArea(emails: readonly Unconnected[]): [string, Unconnected[]][] {
  const areas = new Map<string, Unconnected[]>();
  for (const email of emails) {
    areas.set(email.extensionLabel, [...(areas.get(email.extensionLabel) ?? []), email]);
  }
  return [...areas];
}

/** The address in a sender's resource, `email-send://sender/hello%40example.com`. */
const addressOf = (url: string) => decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));

export function MailToConnect() {
  const state = useOp("routineMail.get", {});
  const connections = useOp("connection.list", { scope: "usable" }, { staleTime: 15_000 });
  const waiting = state.data?.unconnected ?? [];
  if (!waiting.length || !connections.data) return null;
  const addresses = connections.data.items.flatMap((c) => {
    const sender = c.resources[0];
    return c.vendor === "email-send" && c.scope === "org" && c.status === "active" && sender
      ? [{ id: c.id, address: addressOf(sender.url) }]
      : [];
  });
  return (
    <Alert variant="warning" data-testid="mail-to-connect">
      <MailWarningIcon />
      <AlertTitle>{notSent(waiting.length)}</AlertTitle>
      <AlertDescription className="grid justify-items-start gap-3">
        {addresses.length ? (
          <>
            <p>They need your yes before they can use your email address.</p>
            <LetThemSend emails={waiting} addresses={addresses} />
          </>
        ) : (
          <>
            <p>There is no email address to send them from yet.</p>
            <Button asChild size="sm">
              <Link to="/settings/integrations">Add an email address</Link>
            </Button>
          </>
        )}
      </AlertDescription>
    </Alert>
  );
}

function LetThemSend({
  emails,
  addresses,
}: {
  emails: readonly Unconnected[];
  addresses: readonly { id: string; address: string }[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const bind = useOpMutation("automation.bindConnections", { invalidates: ["routineMail."] });
  const from = addresses.find((a) => a.id === chosen) ?? addresses[0];
  if (!from) return null;

  async function allow(connectionId: string, address: string) {
    try {
      await bind.mutateAsync({ connectionId, ids: emails.map((e) => e.id) });
      toast.success(`Automatic emails now go from ${address}`);
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        See them and turn them on
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send these from {from.address}?</AlertDialogTitle>
            <AlertDialogDescription>
              You can stop any of them later, in Automations.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {addresses.length > 1 && (
            <Field>
              <FieldLabel htmlFor={id}>Send from</FieldLabel>
              <Select value={from.id} onValueChange={setChosen} disabled={bind.isPending}>
                <SelectTrigger id={id} className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {addresses.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.address}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a list that scrolls is reached by keyboard */}
          <section aria-label="Emails" tabIndex={0} className="max-h-72 overflow-y-auto text-sm">
            {byArea(emails).map(([area, list]) => (
              <div key={area} className="mb-3">
                <h3 className="font-medium">{area}</h3>
                <ul className="text-muted-foreground">
                  {list.map((email) => (
                    <li key={email.id}>{email.label}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bind.isPending}
              onClick={(event) => {
                event.preventDefault();
                void allow(from.id, from.address);
              }}
            >
              {bind.isPending ? "Turning on…" : "Send them"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
