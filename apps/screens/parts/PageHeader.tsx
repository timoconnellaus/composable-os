// A page's header as the design draws it: its count beside the title and the page's one action.
import { Button } from "@composable-os/ui/components/button";
import { PageHeader } from "@composable-os/ui/components/page-header";
import { PlusIcon } from "lucide-react";

export default function PageHeaderPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const phone = values.breakpoint === "phone";
  return (
    <PageHeader
      longTitle={values.longTitle === "true"}
      title={texts.title ?? "Page title"}
      count={values.count !== "false"}
      value={7}
      back={values.back === "true"}
      backLabel={texts.backLabel ?? "Back"}
      hasDescription={values.hasDescription !== "false"}
      description={texts.description ?? "Description"}
      actions={
        phone ? (
          <Button size="icon-touch" aria-label="New job">
            <PlusIcon />
          </Button>
        ) : (
          <Button>
            <PlusIcon />
            New job
          </Button>
        )
      }
    />
  );
}
