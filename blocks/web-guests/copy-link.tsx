import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

/** A link to pass on, with a way to copy it. A guest's is shown once: another is made in its place. */
export function CopyLink({ url, label = "Their link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const id = useId();
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex gap-2">
        <Input id={id} readOnly value={url} onFocus={(event) => event.target.select()} />
        <Button
          type="button"
          className="max-md:h-11"
          onClick={() =>
            void navigator.clipboard?.writeText(url).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}
