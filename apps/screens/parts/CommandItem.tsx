// The parts checks' drawing of CommandItem: an item in its list; state=selected is the command's value (stage 95).
import { Command, CommandItem, CommandList } from "@composable-os/ui/components/command";
import { UserIcon } from "lucide-react";

export default function CommandItemPreview({ values }: { values: Record<string, string> }) {
  return (
    <Command value={values.state === "selected" ? "profile" : "nothing"} className="bg-transparent">
      <CommandList>
        <CommandItem value="profile" disabled={values.disabled === "true"}>
          <UserIcon />
          Profile
        </CommandItem>
      </CommandList>
    </Command>
  );
}
