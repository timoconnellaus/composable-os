import { t } from "@composable-os/pack-jobs/messages";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { PageHeader } from "@composable-os/ui/components/page-layout";

export function NoInvoicesView() {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.invoices.toSend.title")} count={false} />
      <div className="flex flex-col gap-4 md:px-6 md:py-12 items-center self-stretch max-md:px-4 max-md:py-8">
        <>
          <EmptyState className="w-128 max-md:hidden" title={t("trade.invoices.empty.title")} />
          <EmptyState className="self-stretch md:hidden" title={t("trade.invoices.empty.title")} />
        </>
      </div>
    </div>
  );
}
