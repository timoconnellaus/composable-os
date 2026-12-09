// The parts checks' preview of PageHeader (design/tools/parts-styles.mjs, parts-pictures.mjs): the
// page's head with what its design's variant holds. A long title is the design's own long words.
import { PlusIcon } from "lucide-react";
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { PageCount } from "../../../packages/ui/src/components/page-header.tsx";
import { PageHeader } from "../../../packages/ui/src/components/page-layout.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const phone = values.breakpoint === "phone";
  return (
    <PageHeader
      title={texts.title ?? "Page title"}
      count={<PageCount value={7} />}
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
