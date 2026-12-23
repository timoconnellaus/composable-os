import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface NoPropertiesViewProps {
  newPress?: Partial<ComponentProps<typeof Button>>;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
}

export function NoPropertiesView({ newPress, buttonPress }: NoPropertiesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.properties.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...newPress}>
              <PlusIcon />
              {t("trade.properties.new")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.properties.title")}
          count={false}
          actions={
            <Button
              className="w-11 shrink-0 h-11"
              variant="default"
              size="icon-touch"
              {...buttonPress}
            >
              <PlusIcon />
            </Button>
          }
        />
      </>
      <div className="flex flex-col gap-4 md:px-6 md:py-12 items-center self-stretch max-md:px-4 max-md:py-8">
        <>
          <EmptyState className="w-128 max-md:hidden" title={t("trade.properties.empty.title")} />
          <EmptyState
            className="self-stretch md:hidden"
            title={t("trade.properties.empty.title")}
          />
        </>
      </div>
    </div>
  );
}
