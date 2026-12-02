// A log is made by hand from where it shows (stage 86 Part A, `byHand.on`; U31): on a record's
// page, each object whose form is opened from this kind of record offers its form's words as a
// button ("Add a guest" on an event, "Give a course" on a person). The form fills the relation to
// this record and never asks it; the record is made and the page stays, its sections showing the
// new one. The host refuses what the person may not make.
import { Button } from "@composable-os/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { useSchemaObjects } from "#/lib/schema";
import { CreateRecordDialog } from "../fields/create-record-dialog.tsx";
import { type MadeOn, madeOn } from "./list-model.ts";

/** The buttons of the forms opened on record `id` of `object` (`<pack>.<object>` or `person`). */
export function MadeHereButtons({ object, id }: { object: string; id: string }) {
  const schema = useSchemaObjects();
  const forms = madeOn(schema.data?.objects ?? [], object);
  const [making, setMaking] = useState<MadeOn | null>(null);
  if (!forms.length) return null;
  return (
    <>
      {forms.map((form) => (
        <Button
          key={form.object.name}
          variant="outline"
          onClick={() => setMaking(form)}
          data-testid={`made-here-${form.object.name}`}
        >
          <PlusIcon />
          {form.object.byHand?.label}
        </Button>
      ))}
      {making && (
        <CreateRecordDialog
          object={making.object}
          on={{ field: making.field, id }}
          open
          onOpenChange={(open) => !open && setMaking(null)}
          onCreated={() => setMaking(null)}
        />
      )}
    </>
  );
}
