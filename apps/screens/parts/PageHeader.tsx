// The parts checks' preview of PageHeader (design/tools/parts-styles.mjs, parts-pictures.mjs): the
// header region of PageLayout with what its design's variant holds, over an empty body.
import { PlusIcon } from "lucide-react";
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { PageCount } from "../../../packages/ui/src/components/page-header.tsx";
import { PageLayout } from "../../../packages/ui/src/components/page-layout.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  const phone = values.breakpoint === "phone";
  return (
    <PageLayout
      title={values.longTitle === "true" ? "Replace toilet inlet valve and cistern" : "Page title"}
      count={<PageCount value={7} />}
      description="Description"
      scroll="none"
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
    >
      {null}
    </PageLayout>
  );
}
