// The parts checks' drawing of Badge (stage 95): one pointed at or focused is a link, as only a link badge answers the pointer.
import { Badge } from "@composable-os/ui/components/badge";

type Variant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";

export default function BadgePreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const variant = (values.variant ?? "default") as Variant;
  if (values.state === "hover" || values.state === "focus")
    return (
      <Badge variant={variant} asChild>
        <a href="#badge">{texts.label}</a>
      </Badge>
    );
  return <Badge variant={variant}>{texts.label}</Badge>;
}
