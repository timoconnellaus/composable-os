// The parts the jobs screens share: tiles, fields, invoice lines and parties, the job report's
// sections and photos, and a work order's steps.
import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { TileRow, TodayTile } from "../ui-today/today.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface AgencyTilesPhoneProps extends Omit<ComponentProps<"div">, "children"> {
  unpaidCount?: number;
  unpaid: number;
  currency: string;
  attentionLabel: string;
  overdueCount?: number;
  oldestDays?: number;
  overdue: number;
  termsDays?: number;
  usualTimeToPay: string;
  className?: string;
}

export function AgencyTilesPhone({
  unpaidCount,
  unpaid,
  currency,
  attentionLabel,
  overdueCount,
  oldestDays,
  overdue,
  termsDays,
  usualTimeToPay,
  className,
  ...props
}: AgencyTilesPhoneProps) {
  return (
    <div className={cn("flex flex-col gap-3 items-start", className)} {...props}>
      <TileRow
        className="self-stretch"
        tiles={
          <>
            <TodayTile
              className="min-w-0 flex-1 h-28.5 min-w-35"
              label={t("trade.agency.tile.unpaidInvoices")}
              value={formatMinor(unpaid, currency)}
              detail={t("trade.agency.tile.invoiceCount", { unpaidCount })}
              hasDetail
              hasCompare={false}
              attention={false}
              twoLineLabel={false}
              attentionLabel={attentionLabel}
            />
            <TodayTile
              className="min-w-0 flex-1 min-w-35"
              label={t("trade.agency.tile.overdueInvoices")}
              value={formatMinor(overdue, currency)}
              detail={t("trade.agency.tile.overdueDetail", { overdueCount, oldestDays })}
              hasDetail
              hasCompare={false}
              attention={false}
              twoLineLabel={false}
              attentionLabel={attentionLabel}
            />
            <TodayTile
              className="min-w-0 flex-1 min-w-35"
              label={t("trade.agency.tile.usualTimeToPay")}
              value={usualTimeToPay}
              detail={t("trade.agency.tile.terms", { termsDays })}
              hasDetail
              hasCompare={false}
              attention={false}
              twoLineLabel={false}
              attentionLabel={attentionLabel}
            />
          </>
        }
      />
    </div>
  );
}
