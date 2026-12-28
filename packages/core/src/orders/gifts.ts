// Paying what you like, and giving something on top (stage 183, ADR 2432). The buyer says an amount;
// the host takes it only where the record says so, and holds it to the least and to a most.
//
// - A thing whose `payWhatYouLike.on` is ticked costs what the buyer says, from `least` up. Said
//   nothing, it costs what is suggested, else its price.
// - A thing with a `cause` takes a gift on top. It is a line of its own, named after the cause, so a
//   receipt and the reports say what was given and what was paid. Money off never touches it, it is
//   not taxed, and it is not given back when a place is given up.

/** What an order's line for a gift names as its object: the host's own line. */
export const GIFT_LINE = "gift";
/** The finance category gifts are counted in. */
export const GIFT_CATEGORY = { key: "gifts", label: "Gifts" };
/** The tax code of a gift, at the payment provider: not taxed. */
export const GIFT_TAX_CODE = "txcd_00000000";
/** The most one may be, in the currency's major unit: more than that is a slip of the finger. */
export const SAID_MOST = 10_000;
