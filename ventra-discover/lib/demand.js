import { z } from 'zod';

const retailers = {
  'target.com': 'Target', 'walmart.com': 'Walmart', 'amazon.com': 'Amazon',
  'bestbuy.com': 'Best Buy', 'ebay.com': 'eBay', 'homedepot.com': 'Home Depot',
  'costco.com': 'Costco', 'chewy.com': 'Chewy', 'etsy.com': 'Etsy',
};

export const signalSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('monthly_purchases'), value: z.number().int().positive(), url: z.url({ protocol: /^https$/ }), detail: z.string().min(3).max(240) }),
  z.object({ kind: z.literal('bestseller_badge'), url: z.url({ protocol: /^https$/ }), detail: z.string().min(3).max(240) }),
  z.object({ kind: z.literal('category_rank'), value: z.number().int().positive(), url: z.url({ protocol: /^https$/ }), detail: z.string().min(3).max(240) }),
]);

export function retailer(url) {
  const host = new URL(url).hostname.toLowerCase();
  const match = Object.keys(retailers).find(domain => host === domain || host.endsWith('.' + domain));
  return match ? retailers[match] : null;
}

function signalPoints(signal) {
  if (signal.kind === 'monthly_purchases') return Math.min(90, Math.round(20 * Math.log10(1 + signal.value)));
  if (signal.kind === 'category_rank') return Math.max(35, 85 - 10 * Math.log10(signal.value));
  return 55;
}

export function demandEvidence(product) {
  const independent = new Map();
  for (const entry of product.marketSignals || []) {
    const parsed = signalSchema.safeParse(entry);
    if (!parsed.success) continue;
    const signal = parsed.data;
    const source = retailer(signal.url);
    if (!source) continue;
    const points = signalPoints(signal);
    if (!independent.has(source) || independent.get(source).points < points) {
      independent.set(source, { source, points });
    }
  }
  const sources = [...independent.values()].sort((a, b) => b.points - a.points);
  return {
    sourceCount: sources.length,
    points: sources.length ? Math.min(100, Math.round(sources[0].points + Math.min(sources.length - 1, 2) * 8)) : null,
  };
}

export function marketTop(products) {
  return products.map(product => ({ product, ...demandEvidence(product) }))
    .filter(entry => entry.points !== null)
    .sort((a, b) => b.points - a.points || b.sourceCount - a.sourceCount || a.product.name.localeCompare(b.product.name))
    .slice(0, 10);
}
