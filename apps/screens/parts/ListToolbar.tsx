// A list's toolbar as the design draws it: its filters on the left, its views on the right.
import { Button } from "@composable-os/ui/components/button";
import { ViewTypeSwitcher } from "@composable-os/ui/components/data-table";
import { ListToolbar } from "@composable-os/ui/components/page-layout";
import { Select, SelectTrigger, SelectValue } from "@composable-os/ui/components/select";
import { Columns3Icon, ListFilterIcon } from "lucide-react";

export default function ListToolbarPreview() {
  return (
    <ListToolbar
      filters={
        <>
          <Select value="in">
            <SelectTrigger size="sm" className="w-32" aria-label="Stock">
              <SelectValue>In stock</SelectValue>
            </SelectTrigger>
          </Select>
          <Select value="anywhere">
            <SelectTrigger size="sm" className="w-44" aria-label="Kept in">
              <SelectValue>Anywhere</SelectValue>
            </SelectTrigger>
          </Select>
          <Button variant="outline" size="sm">
            <ListFilterIcon />
            Filter
          </Button>
        </>
      }
      views={
        <>
          <ViewTypeSwitcher tableLabel="Table" boardLabel="Board" calendarLabel="Calendar" />
          <Button variant="outline" size="sm">
            <Columns3Icon />
            Columns
          </Button>
        </>
      }
    />
  );
}
