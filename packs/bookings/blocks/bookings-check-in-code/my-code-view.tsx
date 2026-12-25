// The member's check-in code on the gym's website, for a member at the door without the app: a QR
// code that changes every 30 seconds.
import { t } from "@composable-os/pack-bookings/messages";
import type { ReactNode } from "react";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";

export interface WebsiteMyCodeViewProps {
  summary: string;
  qr: ReactNode;
  code: string;
  seconds: number;
}

export function WebsiteMyCodeView({ summary, qr, code, seconds }: WebsiteMyCodeViewProps) {
  return (
    <div className="flex flex-col md:px-40 md:pt-8 md:pb-12 items-start overflow-hidden max-md:px-4 max-md:pt-5 max-md:pb-8">
      <div className="flex flex-col gap-6 items-start self-stretch overflow-hidden">
        <PageHeader
          className="self-stretch"
          title={t("gym.door.myCode")}
          description={summary}
          count={false}
        />
        <div className="flex flex-col gap-3 items-center self-stretch overflow-hidden">
          <div
            className="flex flex-col p-4 items-start bg-white rounded-[12px] overflow-hidden"
            data-callers
          >
            {qr}
          </div>
          <h2 className="text-xl font-semibold text-foreground">{code}</h2>
          <span className="text-[13px] leading-4.5 text-muted-foreground">
            {t("gym.app.newCodeIn", { seconds })}
          </span>
        </div>
      </div>
    </div>
  );
}

// The code on the gym's website (stage 96 step 9), for a member at the door without the app. The
// code is the host's (`me.code`): it changes every 30 seconds, so it is asked for again when the
// host says (`refreshAt`), and the seconds until then are counted down here. The QR is drawn by the
// site (`Qr`), as the app's is.
import { type BookingsHooks, codeDigits, secondsUntil } from "@composable-os/pack-bookings/client";
import { type ComponentType, useEffect, useState } from "react";

/** Draws a QR code of `value`, `size` pixels square. */
export type WebQrCode = ComponentType<{ value: string; size: number }>;

export function WebsiteMyCode({
  bookings,
  Qr,
  summary,
}: {
  bookings: Pick<BookingsHooks, "useMyCode">;
  Qr: WebQrCode;
  /** The line under the title: the member and their membership, as the site knows them. */
  summary?: string;
}) {
  const code = bookings.useMyCode();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const refreshAt = code.data?.refreshAt;
  const refetch = code.refetch;
  useEffect(() => {
    if (!refreshAt) return;
    const wait = Math.max(0, Date.parse(refreshAt) - Date.now()) + 250;
    const timer = setTimeout(() => refetch?.(), wait);
    return () => clearTimeout(timer);
  }, [refreshAt, refetch]);
  const own = code.data?.codes.find((c) => c.own);
  return (
    <WebsiteMyCodeView
      summary={summary ?? own?.givenName ?? ""}
      qr={own ? <Qr value={own.payload} size={168} /> : null}
      code={own ? codeDigits(own.payload) : ""}
      seconds={refreshAt ? secondsUntil(refreshAt, now) : 30}
    />
  );
}
