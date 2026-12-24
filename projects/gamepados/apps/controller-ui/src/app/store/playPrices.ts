// ─── Google Play's own prices ────────────────────────────────────────────────
//
// On the Play build the price of a Play product belongs to Google Play: it is set in Play Console, per
// country and currency, and Google charges exactly that. So the plan card shows the price Play itself
// reports for the product (BillingBridge.queryPlayPrices -> window.onPlayPrices), in the player's own
// currency. Asked until Play has named a price, at most every 30 s (each time the plans are opened); a product Play
// cannot find is simply left out and the card falls back (see PlanPanel's PlanCard).

import { queryPlayPrices } from "../platform/native";

const prices = new Map<string, string>();
const asked = new Map<string, number>();   // when Play was last asked for it
const ASK_AGAIN_MS = 30_000;
const listeners = new Set<() => void>();
let version = 0;

function install() {
  const w = window as unknown as { onPlayPrices?: (json: string) => void };
  if (w.onPlayPrices) return;
  w.onPlayPrices = (json: string) => {
    try {
      const o = JSON.parse(json) as Record<string, unknown>;
      for (const [id, price] of Object.entries(o)) if (typeof price === "string" && price.trim()) prices.set(id, price.trim());
    } catch { /* an unreadable answer: keep what we had */ }
    version++;
    listeners.forEach((fn) => fn());
  };
}

/** The price Google Play shows for this product, e.g. "₹19.00", or null when Play has not said (yet). */
export function getPlayPrice(productId: string | undefined): string | null {
  return productId ? prices.get(productId) ?? null : null;
}

/** For useSyncExternalStore: changes whenever Play answers. */
export function getPlayPricesVersion(): number {
  return version;
}

export function onPlayPricesChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Ask Play for these products' prices. Does nothing in a build without Play Billing. A question Play never answered
 *  (no connection at that moment) is asked again the next time the plans are opened, not only after a restart. */
export function requestPlayPrices(ids: (string | undefined)[]): void {
  const now = performance.now();
  const fresh = ids.filter((id): id is string => !!id && !prices.has(id) && now - (asked.get(id) ?? -Infinity) > ASK_AGAIN_MS);
  if (!fresh.length) return;
  install();
  if (queryPlayPrices(fresh)) fresh.forEach((id) => asked.set(id, now));
}
