// What staff do with the shop (stage 185): lend and take back, set up hire, count the shelf and sell
// at the desk. Hooks over the client, and the words worked out from an answer. It holds no rules: what
// is free, what it costs, what is left and what was charged are the host's answers.
import {
  dateIn,
  formatClock,
  formatDay,
  formatDayTime,
  formatMajor,
  type PackClient,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  findPeople,
  giveBack,
  handOut,
  hireChoices,
  hires,
  lendOne,
  longer,
  putBackOut,
  saveHire,
  whatsOut,
} from "../hire-tools.ts";
import { t } from "../messages/en.ts";
import type { shelf } from "../shelf-tools.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

export const LOAN = "shop.loan";

/** How somebody pays at the desk, in the order the screen offers them. */
export const PAID_BY = ["card_machine", "cash", "transfer"] as const;
export type PaidBy = (typeof PAID_BY)[number];

/** An order as the desk's sale needs it. */
export interface DeskOrder {
  id: string;
  state: string;
  currency: string;
  total: number;
  balance: number;
}
export interface DeskQuote {
  currency: string;
  lines: {
    recordId: string;
    title: string;
    quantity: number;
    unitPrice: number;
    total: number;
    discount: number;
  }[];
  discount: number;
  total: number;
  ready: boolean;
  problems: { rule: string; message: string; line?: number }[];
}

export type ShopStaffOperations = {
  "x.shop.whatsOut": { kind: "query" } & Io<typeof whatsOut>;
  "x.shop.hires": { kind: "query" } & Io<typeof hires>;
  "x.shop.hireChoices": { kind: "query" } & Io<typeof hireChoices>;
  "x.shop.findPeople": { kind: "query" } & Io<typeof findPeople>;
  "x.shop.saveHire": { kind: "mutation" } & Io<typeof saveHire>;
  "x.shop.lendOne": { kind: "mutation" } & Io<typeof lendOne>;
  "x.shop.handOut": { kind: "mutation" } & Io<typeof handOut>;
  "x.shop.giveBack": { kind: "mutation" } & Io<typeof giveBack>;
  "x.shop.putBackOut": { kind: "mutation" } & Io<typeof putBackOut>;
  "x.shop.longer": { kind: "mutation" } & Io<typeof longer>;
  "x.shop.shelf": { kind: "query" } & Io<typeof shelf>;
  "lend.charge": {
    kind: "mutation";
    input: { object: string; id: string; amount: number };
    output: { id: string; charged: number; orderId: string | null };
  };
  "location.list": {
    kind: "query";
    input: Record<string, never>;
    output: { items: { id: string; name: string; main: boolean; state: "open" | "closed" }[] };
  };
  "stock.count": {
    kind: "mutation";
    input: {
      object: string;
      id: string;
      counted: boolean;
      onHand?: number;
      at?: { location: string; onHand: number }[];
    };
    output: { counted: boolean; onHand: number | null };
  };
  "stock.adjust": {
    kind: "mutation";
    input: { object: string; id: string; place?: string; quantity: number; reason: string };
    output: { onHand: number };
  };
  "record.update": {
    kind: "mutation";
    input: { object: string; id: string; values: Record<string, unknown> };
    output: { id: string };
  };
  /** What the person at the desk may do, for the sale to say before it starts what they can't. */
  "user.me": { kind: "query"; input: Record<string, never>; output: { permissions: string[] } };
  "credit.get": {
    kind: "query";
    input: { personId: string };
    output: { balance: number; currency: string };
  };
  "order.cancel": { kind: "mutation"; input: { id: string }; output: DeskOrder };
  "order.useCredit": {
    kind: "mutation";
    input: { id: string };
    output: { used: number; order: DeskOrder };
  };
  "order.recordPayment": {
    kind: "mutation";
    input: { id: string; amount: number; kind: PaidBy; receivedOn: string };
    output: { paymentId: string; order: DeskOrder };
  };
};
type Out<N extends keyof ShopStaffOperations> = ShopStaffOperations[N]["output"];

export type WhatsOut = Out<"x.shop.whatsOut">;
export type LoanRow = WhatsOut["out"][number];
export type HireSetup = Out<"x.shop.hires">;
export type HireRow = HireSetup["hires"][number];
export type HireChoices = Out<"x.shop.hireChoices">;
export type HireChoice = HireChoices["hires"][number];
export type HireEach = HireChoice["ways"][number]["each"];
export type SaveHire = ShopStaffOperations["x.shop.saveHire"]["input"];
export type Shelf = Out<"x.shop.shelf">;
export type ShelfRow = Shelf["rows"][number];

// --- Words worked out from an answer (display only) ----------------------------------------------

/** When a hire is due back, or until when a kept one is paid: "Due back today, 7:00 pm". */
export function dueWords(
  loan: Pick<LoanRow, "due" | "state" | "each" | "paidTo" | "price">,
  zone: string | null,
  now = new Date(),
): string {
  if (!loan.due) {
    if (!loan.paidTo || !loan.price) return t("shop.due.kept");
    const day = formatDay(loan.paidTo, { zone, year: false });
    return t(loan.each === "week" ? "shop.due.keptWeek" : "shop.due.keptMonth", { day });
  }
  const today = dateIn(loan.due, zone) === dateIn(now, zone);
  const late = loan.state === "late" || Date.parse(loan.due) < now.getTime();
  if (today) {
    return t(late ? "shop.due.wasToday" : "shop.due.today", { time: formatClock(loan.due, zone) });
  }
  const day = formatDay(loan.due, { zone, weekday: "short", year: false });
  return t(late ? "shop.due.was" : "shop.due.day", { day });
}

export const isLate = (loan: Pick<LoanRow, "due" | "state">, now = new Date()) =>
  loan.state === "late" || (loan.due !== null && Date.parse(loan.due) < now.getTime());

/** "$5.00, back by 7:00 pm" or "$12.00 each month, until given up". */
export function wayWords(
  way: { each: HireEach; price: number },
  dueBack: string,
  currency: string | null,
  zone: string | null,
  now = new Date(),
): string {
  const price = way.price ? formatMajor(way.price, currency) : t("shop.free");
  return t(`shop.each.${way.each}`, { price, when: backWhen(dueBack, zone, now) });
}

const backWhen = (dueBack: string, zone: string | null, now: Date) =>
  dateIn(dueBack, zone) === dateIn(now, zone)
    ? formatClock(dueBack, zone)
    : formatDayTime(dueBack, { zone, weekday: "short", year: false });

/** The same way without its price: "Back by 7:00 pm", "Each month, until given up". */
export const wayLine = (
  way: { each: HireEach },
  dueBack: string,
  zone: string | null,
  now = new Date(),
): string => t(`shop.way.${way.each}`, { when: backWhen(dueBack, zone, now) });

type Unit = HireChoice["units"][number];
/** One to pick, with what tells it from the others: "Locker 12, Tall, Annexe". */
export const unitWords = (unit: Pick<Unit, "name" | "size" | "place">): string =>
  [unit.name, unit.size, unit.place].filter(Boolean).join(", ");

/** Several alike in one place have nothing to choose between. */
export const numberedUnits = (hire: Pick<HireChoice, "name" | "units">): boolean =>
  hire.units.some((u) => u.name !== hire.name || u.size);

/** Whether the free ones are at more than one location. */
export const atSeveralPlaces = (hire: Pick<HireChoice, "units">): boolean =>
  new Set(hire.units.map((u) => u.place)).size > 1;

/** How long one is lent for: "One visit", "2 days". */
export const lastsWords = (hire: Pick<HireRow, "length" | "lengthUnit">): string =>
  t(`shop.lasts.${hire.lengthUnit}`, { count: hire.length ?? 1 });

/** An item and which version of it: "Club hoodie, Large / Black". */
export const shelfName = (row: Pick<ShelfRow, "item" | "version">): string =>
  row.version ? `${row.item}, ${row.version}` : row.item;

/**
 * What the button of a sale says is taken, and how much of their credit goes first. The host spends
 * the credit and answers what is left on the order; the screen takes nothing when that is not this.
 */
export function saleToPay(
  sale: Pick<DeskQuote, "total" | "currency"> | undefined,
  credit: { balance: number; currency: string } | undefined,
  spend: boolean,
): { credit: number; fromCredit: number; toPay: number } {
  const total = sale?.total ?? 0;
  const has = credit && credit.currency === sale?.currency ? credit.balance : 0;
  const fromCredit = spend ? Math.min(has, total) : 0;
  return { credit: has, fromCredit, toPay: total - fromCredit };
}

/**
 * What the host said when it refused, for staff: its own words where it gave any. A pack's tool
 * carries them in its details.
 */
export function staffRefusal(error: unknown): string {
  const e = error as { code?: unknown; message?: unknown } | null;
  return typeof e?.code === "string" && typeof e.message === "string" && e.code !== "internal"
    ? e.message
    : t("shop.failed");
}

// --- Hooks ---------------------------------------------------------------------------------------

export const SHOP_STAFF_HOOKS_CALL = {
  useWhatsOut: ["x.shop.whatsOut"],
  useHires: ["x.shop.hires"],
  useHireChoices: ["x.shop.hireChoices"],
  useFindPeople: ["x.shop.findPeople"],
  useSaveHire: ["x.shop.saveHire"],
  useLend: ["x.shop.lendOne"],
  useHandOut: ["x.shop.handOut"],
  useGiveBack: ["x.shop.giveBack"],
  usePutBackOut: ["x.shop.putBackOut"],
  useLonger: ["x.shop.longer"],
  useChargeNotBack: ["lend.charge"],
  useShelf: ["x.shop.shelf"],
  useLocationList: ["location.list"],
  useCountThis: ["stock.count"],
  useCorrectCount: ["stock.adjust"],
  useSetValue: ["record.update"],
  useTheirCredit: ["credit.get"],
  useMayTakePayments: ["user.me"],
  useCancelSale: ["order.cancel"],
  useSpendCredit: ["order.useCredit"],
  useTakePayment: ["order.recordPayment"],
} as const;

export function staffHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<ShopStaffOperations>,
) {
  return {
    /** Who has something, and what is kept to hand out. */
    useWhatsOut: (input: ShopStaffOperations["x.shop.whatsOut"]["input"] = {}) =>
      useQuery(api.query("x.shop.whatsOut", input)),
    /** What can be hired, as it is set up. */
    useHires: () => useQuery(api.query("x.shop.hires", {})),
    /** What is free to lend this person now; nothing is asked until somebody is chosen. */
    useHireChoices: (personId: string | null, location?: string) =>
      useQuery({
        ...api.query("x.shop.hireChoices", {
          ...(personId ? { personId } : {}),
          ...(location ? { location } : {}),
        }),
        enabled: personId !== null,
      }),
    /** People by name, once two letters are typed. */
    useFindPeople: (typed: string) =>
      useQuery({
        ...api.query("x.shop.findPeople", { query: typed.trim().padEnd(2, "-") }),
        enabled: typed.trim().length > 1,
      }),
    useSaveHire: () => useMutation(api.mutation("x.shop.saveHire")),
    useLend: () => useMutation(api.mutation("x.shop.lendOne")),
    useHandOut: () => useMutation(api.mutation("x.shop.handOut")),
    useGiveBack: () => useMutation(api.mutation("x.shop.giveBack")),
    usePutBackOut: () => useMutation(api.mutation("x.shop.putBackOut")),
    useLonger: () => useMutation(api.mutation("x.shop.longer")),
    useChargeNotBack: () => useMutation(api.mutation("lend.charge")),
    /** The shelf, for a sale (`sale`) or a count, at one location when there are several. */
    useShelf: (input: ShopStaffOperations["x.shop.shelf"]["input"]) =>
      useQuery(api.query("x.shop.shelf", input)),
    useLocationList: () => useQuery(api.query("location.list", {})),
    /** Starts and stops counting a thing. */
    useCountThis: () => useMutation(api.mutation("stock.count")),
    /** Puts a count right by how far it is out, so two people counting both land. */
    useCorrectCount: () => useMutation(api.mutation("stock.adjust")),
    /** Changes a value on a record: when staff are told, or that one is not hired out. */
    useSetValue: () => useMutation(api.mutation("record.update")),
    useTheirCredit: (personId: string | null) =>
      useQuery({
        ...api.query("credit.get", { personId: personId ?? "none" }),
        enabled: personId !== null,
      }),
    /** Whether the account may take a payment, so a sale says so before it starts; the host decides. */
    useMayTakePayments: () => {
      const me = useQuery(api.query("user.me", {})).data;
      return me ? me.permissions.includes("orders:payments") : true;
    },
    useCancelSale: () => useMutation(api.mutation("order.cancel")),
    useSpendCredit: () => useMutation(api.mutation("order.useCredit")),
    useTakePayment: () => useMutation(api.mutation("order.recordPayment")),
  };
}
