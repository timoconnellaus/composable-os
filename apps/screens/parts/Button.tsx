// The parts checks' drawing of Button (stage 95): an icon button holds an icon, and a link in a
// sentence is drawn in one, since it takes the size and weight of the words around it.
import { Button } from "@composable-os/ui/components/button";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Button>;

export default function ButtonPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const size = (values.size ?? "default") as NonNullable<Props["size"]>;
  const button = (
    <Button
      variant={(values.variant ?? "default") as NonNullable<Props["variant"]>}
      size={size}
      disabled={values.disabled === "true"}
      aria-invalid={values.invalid === "true"}
    >
      {size.startsWith("icon") ? <PlusIcon /> : (texts.label ?? "Button")}
    </Button>
  );
  return size === "inline" ? <p className="text-sm font-medium">{button}</p> : button;
}
