// Family (stage 48), for the web: who the signed-in customer acts for (a child linked to them)
// and who acts for them (a parent or guardian). The links are the business's: staff make and end
// them (ADR 0540), so linking a child is a sentence here, not a form. Who is linked is the host's
// answer (me.family).
import type { AccountHooks } from "@composable-os/client";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";

export function YourFamily({ account }: { account: Pick<AccountHooks, "useFamily"> }) {
  const family = account.useFamily();
  if (family.isPending) return <p aria-busy="true">Loading your family…</p>;
  if (family.error || !family.data) return <FieldError>We could not load your family.</FieldError>;
  const { dependants, guardians } = family.data;
  return (
    <div className="grid gap-3">
      {dependants.length ? (
        <div className="grid gap-1">
          <h3 className="font-medium">You act for</h3>
          <ul className="grid gap-1" aria-label="You act for">
            {dependants.map((p) => (
              <li key={p.personId}>{p.name}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {guardians.length ? (
        <div className="grid gap-1">
          <h3 className="font-medium">A parent or guardian who acts for you</h3>
          <ul className="grid gap-1" aria-label="Acts for you">
            {guardians.map((p) => (
              <li key={p.personId}>{p.name}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {!dependants.length && !guardians.length ? (
        <EmptyState
          title="Nobody is linked to your account"
          noFirstStep="someone-else-adds"
          description="A child you act for, or a parent or guardian who acts for you, shows here."
          className="py-4 md:py-4"
        />
      ) : null}
      <p className="text-sm">
        To book for a child or agree for them, ask the business to link them to your account.
      </p>
    </div>
  );
}
