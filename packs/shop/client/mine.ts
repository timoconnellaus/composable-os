// What a member does with the shop in the app (stage 185): their lockers and hire, what they asked to
// be told about, what things cost them, and buying to collect at the desk. No rules here: a price, a
// free locker and whether something may be bought in the app are the host's.
import {
  formatDay,
  formatMajor,
  formatMinor,
  type PackClient,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { giveUp, myHires, takeOne } from "../hire-tools.ts";
import { t } from "../messages/en.ts";
import type { tellMe, wantedMine } from "../shelf-tools.ts";
import { dueWords } from "./staff.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** What one thing costs whoever asks (`order.prices`), in the currency's minor unit. */
export interface PriceForMe {
  id: string;
  price: number | null;
  /** The price for people on a plan; null: there is none. */
  member: number | null;
  /** It is for some plans, not every one. */
  somePlans: boolean;
  /** What this person pays; null: nobody in particular asked. */
  yours: number | null;
}
/** An order to collect or on its way, as its buyer reads it. */
export interface MyShipment {
  id: string;
  values: Record<string, unknown>;
}

export type ShopMineOperations = {
  "x.shop.myHires": { kind: "query" } & Io<typeof myHires>;
  "x.shop.takeOne": { kind: "mutation" } & Io<typeof takeOne>;
  "x.shop.giveUp": { kind: "mutation" } & Io<typeof giveUp>;
  "x.shop.tellMe": { kind: "mutation" } & Io<typeof tellMe>;
  "x.shop.wantedMine": { kind: "query" } & Io<typeof wantedMine>;
  "order.prices": {
    kind: "query";
    input: { object: string; ids: string[] };
    output: { currency: string | null; items: PriceForMe[] };
  };
  "order.startInApp": {
    kind: "mutation";
    input: {
      lines: { object: string; id: string; quantity?: number }[];
      delivery?: { object: string; id: string };
    };
    output: { id: string; state: string; expiresAt: string | null };
  };
  "my.list": {
    kind: "query";
    input: { object: string; filter?: unknown; sort?: unknown; limit?: number };
    output: { items: MyShipment[] };
  };
};
type Out<N extends keyof ShopMineOperations> = ShopMineOperations[N]["output"];
export type MyHires = Out<"x.shop.myHires">;
export type MyHire = MyHires["mine"][number];
export type OpenHire = MyHires["open"][number];

/** How somebody's own hire stands: "$12.00 each month. Next payment for it 30 Jun." */
export function mineWords(
  hire: MyHire,
  { currency, timezone }: Pick<MyHires, "currency" | "timezone">,
  now = new Date(),
): string {
  if (hire.state === "booked") return t("shop.waiting");
  if (!hire.due && hire.price && hire.paidTo) {
    return t(hire.each === "week" ? "shop.mine.week" : "shop.mine.month", {
      price: formatMajor(hire.price, currency),
      day: formatDay(hire.paidTo, { zone: timezone, year: false }),
    });
  }
  return dueWords(hire, timezone, now);
}

/** Whether they keep one by the week or month, and have not given it up already. */
export const canGiveUp = (hire: MyHire): boolean =>
  hire.each !== "once" && hire.state !== "booked" && hire.due === null;

/** What giving one up means, before they do: a locker is left empty, gear is brought back. */
export function giveUpWords(hire: MyHire, timezone: string | null): string {
  if (hire.kind === "locker") return t("shop.giveUpSays");
  return t("shop.giveUpGear", { day: formatDay(hire.paidTo, { zone: timezone, year: false }) });
}

/** The same once it is done; `due`: when gear is to be back. */
export const gaveUpWords = (hire: MyHire, due: string | null, timezone: string | null): string =>
  due
    ? t("shop.gaveUpGear", {
        what: hire.name,
        day: formatDay(due, { zone: timezone, year: false }),
      })
    : t("shop.gaveUp", { what: hire.name });

/** What to say of a price: "$20.00", and "$15.00 with your plan" under it when they have one. */
export function priceForMe(
  major: number | null,
  mine: PriceForMe | undefined,
  currency: string | null,
): { price: string; mine: string | null } {
  if (mine && mine.yours !== null && mine.price !== null && mine.yours < mine.price) {
    const less = mine.yours ? formatMinor(mine.yours, currency) : t("shop.free");
    return { price: formatMajor(major, currency), mine: t("shop.youPay", { price: less }) };
  }
  return { price: formatMajor(major, currency), mine: null };
}

/** How an order of theirs stands: "Ready to collect: Front desk". */
export function orderWords(values: Record<string, unknown>): string {
  const place = typeof values.collectAt === "string" ? values.collectAt : null;
  if (values.state === "ready" && place) return t("shop.order.readyAt", { place });
  return t(`shop.order.${String(values.state)}`);
}

export const SHOP_MINE_HOOKS_CALL = {
  useMyHires: ["x.shop.myHires"],
  useTakeOne: ["x.shop.takeOne"],
  useGiveUp: ["x.shop.giveUp"],
  useTellMe: ["x.shop.tellMe"],
  useWanted: ["x.shop.wantedMine"],
  usePricesForMe: ["order.prices"],
  useBuyInApp: ["order.startInApp"],
  useMyOrders: ["my.list"],
} as const;

export function mineHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<ShopMineOperations>,
) {
  return {
    /** What they have on hire, and what they can take. */
    useMyHires: () => useQuery(api.query("x.shop.myHires", {})),
    useTakeOne: () => useMutation(api.mutation("x.shop.takeOne")),
    useGiveUp: () => useMutation(api.mutation("x.shop.giveUp")),
    useTellMe: () => useMutation(api.mutation("x.shop.tellMe")),
    /** What they asked to be told about; not asked for somebody who is not signed in. */
    useWanted: (signedIn = true) =>
      useQuery({ ...api.query("x.shop.wantedMine", {}), enabled: signedIn }),
    /** What these cost them, with their plan's price. */
    usePricesForMe: (variantIds: readonly string[]) => {
      const ids = [...new Set(variantIds)].slice(0, 100);
      return useQuery({
        ...api.query("order.prices", { object: "shop.variant", ids: ids.length ? ids : ["none"] }),
        enabled: ids.length > 0,
      });
    },
    /** Starts an order to pay for in the app, to collect. */
    useBuyInApp: () => useMutation(api.mutation("order.startInApp")),
    /** Their orders still to collect or on their way. */
    useMyOrders: () =>
      useQuery(
        api.query("my.list", {
          object: "shop.shipment",
          filter: { field: "state", op: "in", value: ["to_pack", "packed", "ready", "sent"] },
          sort: { field: "createdAt", direction: "desc" },
          limit: 20,
        }),
      ),
  };
}
