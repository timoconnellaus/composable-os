// Settings → Orders (admins; stage 25): the currency every order is in, how long an unpaid order
// lasts, the least part payment towards a balance, and the sites a buyer may come back to after
// paying (order.settings.get / order.settings.update), and credit and gift cards. Payments are taken on the provider's page.
import { COMMON_CURRENCIES } from "@composable-os/core/client";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Switch } from "@composable-os/ui/components/switch";
import { Textarea } from "@composable-os/ui/components/textarea";
import { named } from "@composable-os/ui/lib/cos-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CreditSettings } from "#/components/credit/credit-settings";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { fromMajorInput, toMajorInput } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/orders")({
  staticData: { pageWidth: "narrow" },
  component: OrderSettingsPage,
});

function OrderSettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title="Orders"
      back={{ to: "/settings", label: "Settings" }}
      description={
        <>
          Payments are taken on the payment provider's own page, never in this app. Connect a
          payment account in{" "}
          <Link to="/settings/integrations" className="underline underline-offset-4">
            Settings → Integrations
          </Link>
          .
        </>
      }
    >
      {isAdmin ? (
        <div className="grid gap-6">
          <OrderSettingsForm />
          <PayInAppSettings />
          <MoneyOwedSettings />
          <CreditSettings />
          <TaxSettings />
        </div>
      ) : (
        <p
          className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="note"
        >
          <LockIcon className="size-4" aria-hidden />
          Only admins can change order settings.
        </p>
      )}
    </PageLayout>
  );
}

/**
 * Whether people pay by card in the phone app (stage 171, ADR 2310): on from the start, and in use
 * once card payments are connected. What is used online is bought on the website either way: the host
 * refuses it in the app.
 */
function PayInAppSettings() {
  const settings = useOp("order.settings.get", {});
  const update = useOpMutation("order.settings.update");
  if (settings.isPending) return <Skeleton className="h-28" />;
  if (settings.isError) return null;

  async function save(inApp: boolean) {
    try {
      await update.mutateAsync({ inApp });
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Paying in the phone app</CardTitle>
        <CardDescription>
          For what people use in person, like a class, a room or a pass. It works once card payments
          are connected. Online courses are still bought on the website.
        </CardDescription>
      </CardHeader>
      <CardContent {...named("part", "pay-in-app-settings")}>
        <SettingSentence
          control="switch"
          before="People can pay in the app"
          switchProps={{
            checked: settings.data.inApp,
            disabled: update.isPending,
            onCheckedChange: (on) => void save(on),
          }}
        />
      </CardContent>
    </Card>
  );
}

/** How many days money may be owed before it stops bookings. */
const OWING_CHOICES = [1, 3, 7, 14, 30];
/** What turning it on starts at. */
const OWING_DAYS = 7;

/**
 * Money owed as a reason someone can't book (stage 146, ADR 2060): off until a day is picked. The
 * host works it out each time they try to book, so it is over as soon as it is paid.
 */
function MoneyOwedSettings() {
  const settings = useOp("person.hold.settings.get", {});
  const update = useOpMutation("person.hold.settings.update");
  if (settings.isPending) return <Skeleton className="h-28" />;
  if (settings.isError) return null;
  const days = settings.data.owingDays;
  const words = (n: number) => (n === 1 ? "1 day" : `${n} days`);
  // One set to another number over the API stays in the list.
  const choices = [...new Set([...OWING_CHOICES, ...(days ? [days] : [])])].sort((a, b) => a - b);

  async function save(owingDays: number | null) {
    try {
      await update.mutateAsync({ owingDays });
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Money owed</CardTitle>
        <CardDescription>
          They can still open their account and pay, and can book again as soon as they have.
        </CardDescription>
      </CardHeader>
      <CardContent {...named("part", "money-owed-settings")}>
        <SettingSentence
          control="switch"
          before="Money owed stops bookings"
          switchProps={{
            checked: days !== null,
            disabled: update.isPending,
            onCheckedChange: (on) => void save(on ? OWING_DAYS : null),
          }}
        />
        {days === null ? null : (
          <SettingSentence
            before="when it is owed for more than"
            value={words(days)}
            hasAfter={false}
            selectTriggerProps={{
              value: String(days),
              onValueChange: (value) => void save(Number(value)),
              disabled: update.isPending,
            }}
            selectTriggerChildren={choices.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {words(n)}
              </SelectItem>
            ))}
          />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Tax at checkout (ADR 0479): a human admin's switch, off until turned on, and the product tax
 * code each object for sale is taxed at. The provider (Stripe Tax) works the tax out inside the
 * price, so what a buyer pays does not change.
 */
function TaxSettings() {
  const settings = useOp("order.settings.get", {});
  const update = useOpMutation("order.settings.update");
  const [error, setError] = useState<string | null>(null);
  if (settings.isPending) return <Skeleton className="h-48" />;
  if (settings.isError) return null;
  const current = settings.data;

  async function save(values: { tax?: boolean; taxCodes?: Record<string, string> }) {
    setError(null);
    try {
      await update.mutateAsync(values);
      toast.success("Tax settings saved");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onCodes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const taxCodes: Record<string, string> = {};
    for (const item of current.taxObjects) {
      const code = String(form.get(item.object) ?? "").trim();
      // An object left at its pack's code keeps no override.
      if (code && code !== item.declared) taxCodes[item.object] = code;
    }
    await save({ taxCodes });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tax at checkout</CardTitle>
        <CardDescription>
          The payment provider works out the tax inside each price, from the buyer's billing
          address, or where an event is held. Prices stay what the buyer pays; turning this on
          changes what the company keeps. The provider charges tax only where the company has added
          a tax registration in its own Stripe account: with none, nothing is charged anywhere. See
          the Stripe runbook (docs/payments-stripe-runbook.md) before turning it on.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5" data-testid="tax-settings">
        <div className="flex items-center gap-3">
          <Switch
            id="order-tax"
            checked={current.tax}
            disabled={update.isPending}
            onCheckedChange={(on) => void save({ tax: on })}
          />
          <FieldLabel htmlFor="order-tax">
            {current.tax ? "On: the provider calculates tax" : "Off: no tax is calculated"}
          </FieldLabel>
        </div>
        {current.taxObjects.length ? (
          <form onSubmit={onCodes} className="grid gap-3" key={JSON.stringify(current.taxCodes)}>
            {current.taxObjects.map((item) => (
              <Field key={item.object} className="grid gap-1">
                <FieldLabel htmlFor={`tax-${item.object}`}>
                  {item.label} {item.place ? "(taxed where the event is held)" : ""}
                </FieldLabel>
                <Input
                  id={`tax-${item.object}`}
                  name={item.object}
                  defaultValue={item.code}
                  placeholder={item.declared}
                  className="max-w-48 font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Its pack's code is {item.declared}. Which code applies is the company's call with
                  its accountant.
                </p>
              </Field>
            ))}
            <div>
              <Button type="submit" variant="outline" disabled={update.isPending}>
                Save tax codes
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nothing for sale declares a tax code yet, so nothing would be taxed.
          </p>
        )}
        {error && <FieldError>{error}</FieldError>}
      </CardContent>
    </Card>
  );
}

function OrderSettingsForm() {
  const settings = useOp("order.settings.get", {});
  const update = useOpMutation("order.settings.update");
  const [error, setError] = useState<string | null>(null);

  if (settings.isPending) return <Skeleton className="h-80" />;
  if (settings.isError) {
    return (
      <ErrorState
        title="Could not load order settings"
        error={settings.error}
        onRetry={() => void settings.refetch()}
      />
    );
  }
  const current = settings.data;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const currency = String(form.get("currency") ?? "")
      .trim()
      .toUpperCase();
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
      setError("A currency is three letters, e.g. AUD");
      return;
    }
    const expiryMinutes = Number(form.get("expiryMinutes"));
    if (!Number.isInteger(expiryMinutes) || expiryMinutes < 1) {
      setError("Minutes must be a whole number");
      return;
    }
    const pricedIn = currency || current.currency || "AUD";
    const minPartPayment = fromMajorInput(String(form.get("minPartPayment") ?? ""), pricedIn);
    if (minPartPayment === null) {
      setError(`Enter the least part payment in ${pricedIn}, e.g. 10.00`);
      return;
    }
    const returnOrigins = String(form.get("returnOrigins") ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    try {
      await update.mutateAsync({
        ...(currency ? { currency } : {}),
        expiryMinutes,
        minPartPayment,
        returnOrigins,
      });
      toast.success("Order settings saved");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const pricedIn = current.currency ?? "AUD";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Orders and payments</CardTitle>
        <CardDescription>
          Orders already started keep the currency they were started in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form
          onSubmit={onSubmit}
          className="grid gap-5"
          key={JSON.stringify(current)}
          data-testid="order-settings"
        >
          <Field className="grid gap-2">
            <FieldLabel htmlFor="order-currency">Currency</FieldLabel>
            {/* Picked from the currencies, never typed (ADR 0023, amended 2026-12-01). */}
            <Select name="currency" defaultValue={current.currency ?? undefined}>
              <SelectTrigger id="order-currency" className="w-full sm:w-72">
                <SelectValue placeholder="Pick a currency" />
              </SelectTrigger>
              <SelectContent>
                {[
                  ...new Set([
                    ...(current.currency ? [current.currency] : []),
                    ...COMMON_CURRENCIES,
                  ]),
                ].map((code) => (
                  <SelectItem key={code} value={code}>
                    {code} · {currencyName(code)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {current.currency
                ? "Every new order is in this currency."
                : "Not set yet: nothing can be sold until it is."}
            </p>
          </Field>
          <Field need="required" missing="Add a number of minutes" className="grid gap-2">
            <FieldLabel htmlFor="order-expiry">Minutes an unpaid order lasts</FieldLabel>
            <Input
              id="order-expiry"
              name="expiryMinutes"
              type="number"
              min={1}
              defaultValue={current.expiryMinutes}
              className="max-w-28"
            />
            <p className="text-xs text-muted-foreground">
              An order nothing has been paid on expires after this, and what it held goes back.
            </p>
          </Field>
          <Field need="required" missing="Add the least part payment" className="grid gap-2">
            <FieldLabel htmlFor="order-min-part">Least part payment</FieldLabel>
            <Input
              id="order-min-part"
              name="minPartPayment"
              inputMode="decimal"
              defaultValue={toMajorInput(current.minPartPayment, pricedIn)}
              className="max-w-36"
            />
            <p className="text-xs text-muted-foreground">
              The least a buyer may pay towards a balance at a time, in the order currency.
            </p>
          </Field>
          <Field need="optional" className="grid gap-2">
            <FieldLabel htmlFor="order-origins">Sites a buyer may come back to</FieldLabel>
            <Textarea
              id="order-origins"
              name="returnOrigins"
              defaultValue={current.returnOrigins.join("\n")}
              placeholder="https://shop.example.com"
              rows={4}
            />
            <p className="text-xs text-muted-foreground">
              One site per line. After paying, the provider sends the buyer back to one of these.
            </p>
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <div>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </Form>
      </CardContent>
    </Card>
  );
}

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}
