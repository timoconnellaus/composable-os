// A record's header as the design draws it: who or what it is, and the record's actions.
import { Button } from "@composable-os/ui/components/button";
import { RecordHeader } from "@composable-os/ui/components/record";
import { EllipsisIcon, PlusIcon } from "lucide-react";

export default function RecordHeaderPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const phone = values.breakpoint === "phone";
  const title = texts.title ?? "Mia Brennan";
  const words = title.split(" ");
  return (
    <RecordHeader
      avatar={values.avatar === "square" ? "square" : "round"}
      back={values.back !== "false"}
      backLabel={texts.backLabel ?? "Customers"}
      title={title}
      hasSubtitle={values.hasSubtitle !== "false"}
      subtitle={texts.subtitle ?? ""}
      avatarChildren={(words[0]?.[0] ?? "") + (words.at(-1)?.[0] ?? "")}
      actions={
        <>
          <Button variant="outline" size={phone ? "touch" : "sm"}>
            <PlusIcon />
            Task
          </Button>
          <Button
            variant="outline"
            size={phone ? "icon-touch" : "icon"}
            className={phone ? undefined : "size-8"}
            aria-label="More"
          >
            <EllipsisIcon />
          </Button>
        </>
      }
    />
  );
}
