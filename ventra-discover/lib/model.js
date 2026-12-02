import { z } from 'zod';

const money = z.number().finite().min(0).max(1_000_000);
const signal = z.number().int().min(0).max(100);
export const economicsSchema = z.object({
  price: money.min(0.01), cost: money, shipping: money, fees: money,
  ads: money, returns: money, fixed: money, units: z.number().int().min(0).max(1_000_000),
});
export const requestSchema = z.object({
  brief: z.string().trim().min(3).max(600),
  mode: z.enum(['demo', 'live']),
  priceCap: money.min(5).max(1000),
  fixed: money.max(100000),
  units: z.number().int().min(1).max(100000),
});
export const productSchema = z.object({
  name: z.string().min(3).max(120),
  demand: signal, competition: signal, risk: signal,
  demandNote: z.string().min(3).max(700),
  competitionNote: z.string().min(3).max(700),
  riskNote: z.string().min(3).max(700),
  action: z.string().min(3).max(500),
  evidence: z.array(z.object({
    claim: z.string().min(3).max(500),
    url: z.url({ protocol: /^https?$/ }),
  })).max(6),
  economics: economicsSchema,
});
export const responseSchema = z.object({ products: z.array(productSchema).min(1).max(10) });

const cents = value => Math.round(value * 100);
const clamp = value => Math.min(100, Math.max(0, value));

export function calculate(input) {
  const { price, cost, shipping, fees, ads, returns, fixed } =
    Object.fromEntries(Object.entries(input).map(([key, value]) => [key, cents(value)]));
  const gross = price - cost - shipping;
  const contribution = gross - fees - ads - returns;
  return {
    gross: gross / 100,
    grossMargin: price > 0 ? 100 * gross / price : null,
    contribution: contribution / 100,
    margin: price > 0 ? 100 * contribution / price : null,
    breakEven: contribution > 0 ? Math.ceil(fixed / contribution) : fixed === 0 && contribution === 0 ? 0 : null,
    profit: (contribution * input.units - fixed) / 100,
    maxCpa: (gross - fees - returns) / 100,
  };
}

export function score(product) {
  const { margin } = calculate(product.economics);
  const components = [
    0.30 * product.demand, 0.20 * (100 - product.competition),
    0.35 * clamp((margin ?? 0) * 2.5), 0.15 * (100 - product.risk),
  ];
  return Math.round(components.reduce((sum, value) => sum + value, 0));
}

export function rank(products) {
  return [...products].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}
