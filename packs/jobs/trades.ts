// The trades a business picks from in Jobs settings (stage 104 step 1): for each, the word for
// the people who do the work and a starter list of types of work. Data only: nothing here is a
// rule, nothing here writes a record, and no starter carries a price (a fixed price is the
// business's to set). A product's setup is what gives a new business its trade's list, once the
// trade is known (stage 104 step 17); this pack only says what each list holds.
//
// The lists are the builder's judgement of each trade's common jobs (stage 104, "Decided while
// building"), not a survey. How each is usually priced follows the plan's research: finding a
// fault is by the hour, a common fitting job is a fixed price, and anything sized on site is
// quoted first.

/** How a type of work is priced (the visit type's `pricing`). */
export const PRICING = ["callout", "fixed", "quote"] as const;
export type Pricing = (typeof PRICING)[number];

/** One type of work in a trade's starter list. */
export interface StarterWork {
  /** Unique in its trade, and for ever: what a setup entry that makes it is keyed by. */
  key: string;
  name: string;
  /** Its usual length in minutes. */
  minutes: number;
  pricing: Pricing;
  /** Who does it, where a licence or a ticket is needed ("Gasfitter"). */
  doneBy?: string;
}

export interface Trade {
  value: string;
  label: string;
  /** The word for a person who does the work, singular and lower case: "plumber". */
  worker: string;
  /** The same word for several: "plumbers". */
  workers: string;
  work: readonly StarterWork[];
}

const w = (
  key: string,
  name: string,
  minutes: number,
  pricing: Pricing,
  doneBy?: string,
): StarterWork => ({ key, name, minutes, pricing, ...(doneBy ? { doneBy } : {}) });

const DAY = 480;

export const TRADES: readonly Trade[] = [
  {
    value: "plumbing",
    label: "Plumbing and gas",
    worker: "plumber",
    workers: "plumbers",
    work: [
      w("blocked-drain", "Blocked drain", 60, "callout"),
      w("leaking-tap", "Leaking tap or mixer", 60, "callout"),
      w("toilet-repair", "Toilet repair", 60, "callout"),
      w("burst-pipe", "Burst or leaking pipe", 90, "callout"),
      w("hot-water-repair", "Hot water unit repair", 90, "callout"),
      w("hot-water-replacement", "Hot water unit replacement", 180, "quote"),
      w("gas-appliance-service", "Gas appliance service", 60, "fixed", "Gasfitter"),
      w("gas-leak", "Gas leak, find and repair", 120, "callout", "Gasfitter"),
      w("bathroom-rough-in", "Bathroom or kitchen plumbing", DAY, "quote"),
    ],
  },
  {
    value: "electrical",
    label: "Electrical",
    worker: "electrician",
    workers: "electricians",
    work: [
      w("fault-finding", "Fault finding", 60, "callout"),
      w("power-point", "Power point, add or replace", 60, "fixed"),
      w("light-fitting", "Light fitting, add or replace", 60, "fixed"),
      w("ceiling-fan", "Ceiling fan install", 90, "fixed"),
      w("safety-switch", "Safety switch install", 60, "fixed"),
      w("smoke-alarm", "Smoke alarm install or test", 30, "fixed"),
      w("switchboard-upgrade", "Switchboard upgrade", 240, "quote"),
      w("oven-cooktop", "Oven or cooktop connection", 90, "fixed"),
      w("rewire", "Rewire", DAY, "quote"),
    ],
  },
  {
    value: "airConditioning",
    label: "Air conditioning and refrigeration",
    worker: "technician",
    workers: "technicians",
    work: [
      w("split-service", "Split system service", 60, "fixed"),
      w("split-install", "Split system install", 240, "quote", "Refrigerant handling licence"),
      w("ac-repair", "Air conditioner repair", 90, "callout"),
      w("ducted-service", "Ducted system service", 120, "fixed"),
      w("ducted-install", "Ducted system install", DAY, "quote", "Refrigerant handling licence"),
      w(
        "coolroom-repair",
        "Cool room or fridge repair",
        120,
        "callout",
        "Refrigerant handling licence",
      ),
    ],
  },
  {
    value: "building",
    label: "Building",
    worker: "builder",
    workers: "builders",
    work: [
      w("site-visit", "Site visit to quote", 60, "quote"),
      w("repairs", "Repairs and maintenance", 120, "callout"),
      w("renovation", "Renovation", DAY, "quote"),
      w("extension", "Extension", DAY, "quote"),
      w("deck-pergola", "Deck or pergola", DAY, "quote"),
      w("defects", "Defects and handover", 120, "callout"),
    ],
  },
  {
    value: "carpentry",
    label: "Carpentry",
    worker: "carpenter",
    workers: "carpenters",
    work: [
      w("door-hang", "Door, hang or adjust", 90, "fixed"),
      w("lock-fit", "Lock or handle fit", 60, "fixed"),
      w("repairs", "Timber repairs", 120, "callout"),
      w("skirting-architraves", "Skirting and architraves", 240, "quote"),
      w("deck", "Deck build or repair", DAY, "quote"),
      w("framing", "Framing", DAY, "quote"),
    ],
  },
  {
    value: "painting",
    label: "Painting",
    worker: "painter",
    workers: "painters",
    work: [
      w("site-visit", "Site visit to quote", 45, "quote"),
      w("room", "Room repaint", DAY, "quote"),
      w("interior", "Interior repaint", DAY, "quote"),
      w("exterior", "Exterior repaint", DAY, "quote"),
      w("patch-paint", "Patch and paint", 120, "callout"),
      w("end-of-lease", "End of lease touch-up", 240, "quote"),
    ],
  },
  {
    value: "landscaping",
    label: "Landscaping and gardening",
    worker: "landscaper",
    workers: "landscapers",
    work: [
      w("site-visit", "Site visit to quote", 45, "quote"),
      w("mowing", "Lawn mowing", 60, "fixed"),
      w("maintenance", "Garden maintenance", 120, "callout"),
      w("hedging", "Hedging and pruning", 120, "callout"),
      w("turf", "Turf laying", DAY, "quote"),
      w("paving-retaining", "Paving or retaining wall", DAY, "quote"),
      w("irrigation", "Irrigation install or repair", 180, "quote"),
    ],
  },
  {
    value: "roofing",
    label: "Roofing",
    worker: "roofer",
    workers: "roofers",
    work: [
      w("leak", "Roof leak, find and repair", 120, "callout"),
      w("gutter-clean", "Gutter clean", 90, "fixed"),
      w("gutter-replace", "Gutters and downpipes", DAY, "quote"),
      w("tile-repair", "Tile or sheet repair", 120, "callout"),
      w("restoration", "Roof restoration", DAY, "quote"),
      w("reroof", "Re-roof", DAY, "quote"),
    ],
  },
  {
    value: "tiling",
    label: "Tiling",
    worker: "tiler",
    workers: "tilers",
    work: [
      w("site-visit", "Site visit to quote", 45, "quote"),
      w("repair", "Tile repair", 120, "callout"),
      w("regrout", "Regrout", 180, "quote"),
      w("splashback", "Splashback", 240, "quote"),
      w("floor", "Floor tiling", DAY, "quote"),
      w("bathroom", "Bathroom tiling", DAY, "quote"),
      w("waterproofing", "Waterproofing", 240, "quote", "Waterproofer"),
    ],
  },
  {
    value: "plastering",
    label: "Plastering",
    worker: "plasterer",
    workers: "plasterers",
    work: [
      w("patch", "Patch a wall or ceiling", 120, "callout"),
      w("cornice", "Cornice repair", 120, "callout"),
      w("ceiling", "Ceiling replacement", DAY, "quote"),
      w("sheeting", "Hang and set plasterboard", DAY, "quote"),
    ],
  },
  {
    value: "flooring",
    label: "Flooring",
    worker: "floor layer",
    workers: "floor layers",
    work: [
      w("site-visit", "Measure and quote", 45, "quote"),
      w("repair", "Floor repair", 120, "callout"),
      w("timber", "Timber or hybrid floor install", DAY, "quote"),
      w("carpet", "Carpet install", 240, "quote"),
      w("vinyl", "Vinyl install", 240, "quote"),
      w("sand-polish", "Sand and polish", DAY, "quote"),
    ],
  },
  {
    value: "concreting",
    label: "Concreting",
    worker: "concreter",
    workers: "concreters",
    work: [
      w("site-visit", "Site visit to quote", 45, "quote"),
      w("driveway", "Driveway", DAY, "quote"),
      w("slab", "Slab", DAY, "quote"),
      w("path", "Path or patio", DAY, "quote"),
      w("repair", "Concrete repair", 180, "quote"),
    ],
  },
  {
    value: "bricklaying",
    label: "Bricklaying",
    worker: "bricklayer",
    workers: "bricklayers",
    work: [
      w("site-visit", "Site visit to quote", 45, "quote"),
      w("repair", "Brickwork repair", 180, "callout"),
      w("repointing", "Repointing", DAY, "quote"),
      w("wall", "Brick or block wall", DAY, "quote"),
    ],
  },
  {
    value: "fencing",
    label: "Fencing",
    worker: "fencer",
    workers: "fencers",
    work: [
      w("site-visit", "Measure and quote", 45, "quote"),
      w("repair", "Fence or gate repair", 120, "callout"),
      w("new-fence", "New fence", DAY, "quote"),
      w("gate", "Gate install", 240, "quote"),
      w("pool-fence", "Pool fence", DAY, "quote"),
    ],
  },
  {
    value: "glazing",
    label: "Glazing",
    worker: "glazier",
    workers: "glaziers",
    work: [
      w("broken-window", "Broken window", 90, "callout"),
      w("board-up", "Board up", 60, "callout"),
      w("shower-screen", "Shower screen", 180, "quote"),
      w("mirror", "Mirror", 120, "quote"),
      w("splashback", "Glass splashback", 180, "quote"),
    ],
  },
  {
    value: "locksmithing",
    label: "Locksmithing",
    worker: "locksmith",
    workers: "locksmiths",
    work: [
      w("lockout", "Lockout", 45, "callout"),
      w("rekey", "Rekey locks", 60, "fixed"),
      w("lock-change", "Lock change", 60, "fixed"),
      w("deadlock", "Deadlock install", 90, "fixed"),
      w("key-cutting", "Key cutting on site", 30, "fixed"),
    ],
  },
  {
    value: "handyman",
    label: "Handyman work",
    worker: "handyman",
    workers: "handymen",
    work: [
      w("odd-jobs", "Odd jobs", 120, "callout"),
      w("flat-pack", "Flat pack assembly", 120, "callout"),
      w("hanging", "Hang pictures, shelves or a TV", 60, "fixed"),
      w("door-window", "Door or window repair", 90, "callout"),
      w("gutter-clean", "Gutter clean", 90, "fixed"),
      w("patch-paint", "Patch and paint", 120, "callout"),
    ],
  },
  {
    value: "pestControl",
    label: "Pest control",
    worker: "technician",
    workers: "technicians",
    work: [
      w("general", "General pest treatment", 90, "fixed"),
      w("termite-inspection", "Termite inspection", 90, "fixed"),
      w("termite-treatment", "Termite treatment", 240, "quote"),
      w("rodents", "Rodent treatment", 60, "fixed"),
      w("end-of-lease", "End of lease flea treatment", 60, "fixed"),
    ],
  },
  {
    value: "cleaning",
    label: "Cleaning",
    worker: "cleaner",
    workers: "cleaners",
    work: [
      w("regular", "Regular clean", 120, "fixed"),
      w("deep", "Deep clean", 240, "quote"),
      w("end-of-lease", "End of lease clean", 300, "quote"),
      w("carpet", "Carpet steam clean", 120, "fixed"),
      w("windows", "Window clean", 120, "quote"),
      w("builders", "Builder's clean", DAY, "quote"),
    ],
  },
  {
    value: "other",
    label: "Another trade",
    worker: "technician",
    workers: "technicians",
    work: [
      w("site-visit", "Site visit to quote", 60, "quote"),
      w("service-call", "Service call", 60, "callout"),
      w("repair", "Repair", 120, "callout"),
      w("install", "Install", 240, "quote"),
    ],
  },
];

/** The trades' values, in order: the `trade` setting's options. */
export const TRADE_VALUES = TRADES.map((t) => t.value) as [string, ...string[]];

/** The trade with this value, or null. */
export function tradeOf(value: unknown): Trade | null {
  return TRADES.find((t) => t.value === value) ?? null;
}
