// The forms a business shows in Account, for the website (stage 187, ADR 2476): feedback, or a
// complaint. One form is a button that opens it here; several are a button each. The host says which
// forms there are (`x.forms.accountForms`), and everything else about them is the form block's.
import type { FormsHooks } from "@composable-os/pack-forms/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { FormBlock } from "./form.tsx";

export function FormsInAccount({
  forms,
}: {
  forms: Pick<FormsHooks, "useAccountForms" | "useForm" | "useAnswer">;
}) {
  const { data, isPending, error } = forms.useAccountForms();
  const [open, setOpen] = useState<string | null>(null);
  if (isPending) return <PageSkeleton inPage shape="list" label="the forms" />;
  if (error || !data) {
    return <FieldError>The forms could not be opened just now. Try again shortly.</FieldError>;
  }
  if (open) {
    return (
      <div className="grid gap-4">
        <FormBlock forms={forms} slug={open} within />
        <div>
          <Button variant="outline" onClick={() => setOpen(null)}>
            Close
          </Button>
        </div>
      </div>
    );
  }
  if (!data.items.length) return <EmptyState title="No forms to fill in just now." />;
  return (
    <ul className="grid justify-items-start gap-2">
      {data.items.map((form) => (
        <li key={form.slug}>
          <Button variant="outline" onClick={() => setOpen(form.slug)}>
            {form.title}
          </Button>
        </li>
      ))}
    </ul>
  );
}
