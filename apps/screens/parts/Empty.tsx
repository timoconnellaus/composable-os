// The parts checks' drawing of Empty, as its code link's template draws it: an empty exercise bank (stage 95).
import { Button } from "@composable-os/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@composable-os/ui/components/empty";
import { InboxIcon } from "lucide-react";

export default function EmptyPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Empty>
      <EmptyHeader>
        {values.media === "true" ? (
          <EmptyMedia variant="icon">
            <InboxIcon />
          </EmptyMedia>
        ) : null}
        <EmptyTitle>{texts.title}</EmptyTitle>
        <EmptyDescription>{texts.description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">
        <Button>Add an exercise</Button>
        <Button variant="outline">Use the starter set</Button>
      </EmptyContent>
    </Empty>
  );
}
