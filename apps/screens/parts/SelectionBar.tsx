// The bar over a table's chosen rows as the design draws it.
import { Button } from "@composable-os/ui/components/button";
import { SelectionBar } from "@composable-os/ui/components/data-table";
import { PencilIcon, Trash2Icon } from "lucide-react";

export default function SelectionBarPreview() {
  return (
    <SelectionBar
      count="3 selected"
      selectAllLabel="Select all 128"
      clearLabel="Clear"
      actions={
        <>
          <Button variant="outline" size="sm">
            <PencilIcon />
            Edit
          </Button>
          <Button variant="destructive" size="sm">
            <Trash2Icon />
            Delete
          </Button>
        </>
      }
    />
  );
}
