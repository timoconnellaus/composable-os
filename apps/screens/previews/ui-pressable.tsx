import { Pressable } from "../../../blocks/ui-pressable/pressable.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <Pressable
        className="flex flex-col gap-0.5 rounded-md border border-border bg-card px-4 py-3"
        press={{ onClick: () => {}, "aria-label": "Open the visit" }}
      >
        <span className="text-sm font-medium text-foreground">A pressed layer is a button</span>
        <span className="text-xs text-muted-foreground">
          With the focus ring every pressed thing shows
        </span>
      </Pressable>
      <Pressable
        className="flex flex-col gap-0.5 rounded-md border border-border bg-card px-4 py-3"
        press={{ href: "#example" }}
      >
        <span className="text-sm font-medium text-foreground">With an address it is a link</span>
      </Pressable>
      <Pressable className="flex flex-col gap-0.5 rounded-md border border-border px-4 py-3">
        <span className="text-sm text-muted-foreground">Without a press it is the plain layer</span>
      </Pressable>
    </div>
  );
}
