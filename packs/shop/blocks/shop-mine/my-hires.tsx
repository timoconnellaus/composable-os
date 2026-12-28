// Lockers and hire in My account on the website (stage 185): what somebody has, when it is due or
// next paid, and giving a locker up. It shows for whoever has something.

import {
  canGiveUp,
  gaveUpWords,
  giveUpWords,
  type MyHire,
  type MyHires as MyHiresAnswer,
  mineWords,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

function Mine({
  hire,
  data,
  busy,
  onGiveUp,
}: {
  hire: MyHire;
  data: MyHiresAnswer;
  busy: boolean;
  onGiveUp: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="grid gap-3 border-t px-4 py-3 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block font-medium">{hire.name}</span>
          <span className="block text-muted-foreground text-sm">{mineWords(hire, data)}</span>
        </span>
        {canGiveUp(hire) && !asking ? (
          <Button variant="outline" size="touch" onClick={() => setAsking(true)}>
            {t("shop.giveUp")}
          </Button>
        ) : null}
      </div>
      {asking && canGiveUp(hire) ? (
        <div className="grid gap-3">
          <p className="text-sm">{giveUpWords(hire, data.timezone)}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" size="touch" disabled={busy} onClick={onGiveUp}>
              {t("shop.giveUp")}
            </Button>
            <Button variant="outline" size="touch" onClick={() => setAsking(false)}>
              {t("shop.keepIt")}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function MyHires({ shop }: { shop: Pick<ShopHooks, "useMyHires" | "useGiveUp"> }) {
  const { data, isPending, error, refetch } = shop.useMyHires();
  const give = shop.useGiveUp();
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (isPending) return <PageSkeleton inPage shape="list" label="what you have on hire" />;
  if (error || !data) return <FieldError>{t("shop.notLoaded")}</FieldError>;
  const { timezone } = data;
  async function giveUp(hire: MyHire) {
    setProblem(null);
    setSaid(null);
    try {
      const { due } = await give.mutateAsync({ id: hire.id });
      setSaid(gaveUpWords(hire, due, timezone));
    } catch (refused) {
      setProblem(staffRefusal(refused));
    }
    await refetch?.();
  }
  return (
    <div className="grid gap-3">
      <div role="status">{said ? <p className="text-sm">{said}</p> : null}</div>
      {problem ? <FieldError>{problem}</FieldError> : null}
      {data.mine.length ? (
        <ul className="overflow-hidden rounded-lg border">
          {data.mine.map((hire) => (
            <Mine
              key={hire.id}
              hire={hire}
              data={data}
              busy={give.isPending}
              onGiveUp={() => void giveUp(hire)}
            />
          ))}
        </ul>
      ) : (
        <p>{t("shop.yoursNone")}</p>
      )}
    </div>
  );
}
