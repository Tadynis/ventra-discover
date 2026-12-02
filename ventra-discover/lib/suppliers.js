import { z } from 'zod';
import { calculate, score } from './model.js';

const dollars = z.number().finite().min(0).max(1_000_000);
const quantity = z.number().int().min(1).max(100000);
export const sourcingSchema = z.object({
  zip: z.string().regex(/^\d{5}$/),
  quantities: z.array(quantity).length(2),
});
export const supplierQualitySchema = z.object({
  deliveryDays: z.object({ min: quantity, max: quantity, url: z.url({ protocol: /^https?$/ }).nullable() })
    .refine(range => range.min <= range.max).nullable(),
  reviews: z.object({ rating: z.number().min(0).max(5), count: quantity, url: z.url({ protocol: /^https?$/ }).nullable() }).nullable(),
  sample: z.object({ available: z.boolean(), note: z.string().min(1).max(240), url: z.url({ protocol: /^https?$/ }).nullable() }).nullable(),
  policy: z.object({ defectRemedy: z.boolean(), returnsAccepted: z.boolean(), note: z.string().min(1).max(350), url: z.url({ protocol: /^https?$/ }).nullable() }).nullable(),
});
export const offerSchema = z.object({
  supplier: z.string().min(2).max(120),
  url: z.url({ protocol: /^https?$/ }).nullable(),
  mode: z.enum(['warehouse', 'direct']),
  minOrder: quantity.nullable(),
  quantity,
  unitPrice: dollars.nullable(),
  shippingTotal: dollars.nullable(),
  importTotal: dollars.nullable(),
  fulfillmentPerUnit: dollars.nullable(),
  note: z.string().max(500),
  quality: supplierQualitySchema.nullable().optional(),
});

export function compareOffers(offers, scenario, simulated) {
  return (offers || []).filter(offer => offer.mode === scenario.mode && offer.quantity === scenario.quantity)
    .map(offer => {
      const minimumOk = offer.minOrder !== null && offer.minOrder <= scenario.quantity;
      const values = [offer.unitPrice, offer.shippingTotal, offer.importTotal, offer.fulfillmentPerUnit];
      const complete = minimumOk && values.every(value => Number.isFinite(value)) &&
        (simulated || Boolean(offer.url && offer.checkedAt));
      const delivered = complete
        ? offer.unitPrice + (offer.shippingTotal + offer.importTotal) / scenario.quantity + offer.fulfillmentPerUnit
        : null;
      const status = offer.minOrder !== null && !minimumOk ? 'Kiekis per mažas'
        : delivered === null ? 'Reikia pasiūlymo' : simulated ? 'Pavyzdinis' : 'Kaina su šaltiniu';
      return { ...offer, delivered, status };
    }).sort((a, b) => (a.delivered ?? Infinity) - (b.delivered ?? Infinity) || a.supplier.localeCompare(b.supplier));
}

export function rankTestOffers(offers) {
  const priced = offers.filter(offer => offer.delivered !== null);
  if (!priced.length) return [];
  const cheapest = Math.min(...priced.map(offer => offer.delivered));
  return priced.flatMap(offer => {
    const { deliveryDays, reviews, sample, policy } = offer.quality ?? {};
    if (!deliveryDays || !reviews || !sample || !policy) return [];
    const pricePoints = offer.delivered === 0 ? 40 : 40 * cheapest / offer.delivered;
    const deliveryPoints = 20 * Math.max(0, 1 - (deliveryDays.max - 1) / 30);
    const reviewPoints = 15 * reviews.rating / 5 * Math.min(1, Math.log10(reviews.count + 1) / 2);
    const samplePoints = sample.available ? 10 : 0;
    const policyPoints = (policy.defectRemedy ? 10 : 0) + (policy.returnsAccepted ? 5 : 0);
    return [{ ...offer, testScore: Math.round(pricePoints + deliveryPoints + reviewPoints + samplePoints + policyPoints) }];
  }).sort((a, b) => b.testScore - a.testScore || a.delivered - b.delivered || a.supplier.localeCompare(b.supplier));
}

export function profitableTestOffers(product, scenario, simulated) {
  return rankTestOffers(compareOffers(product.offers, scenario, simulated)).flatMap(offer => {
    const economics = {
      ...product.economics,
      cost: offer.unitPrice,
      shipping: offer.delivered - offer.unitPrice,
      units: scenario.mode === 'direct' ? product.economics.units : scenario.quantity,
    };
    const result = calculate(economics);
    return result.contribution > 0 && result.profit > 0
      ? [{ product, offer, result, score: score({ ...product, economics }) }]
      : [];
  });
}

export function sourcingDecision(top, scenario, simulated) {
  const candidates = top.flatMap(product => profitableTestOffers(product, scenario, simulated).slice(0, 1));
  return candidates.sort((a, b) => b.score - a.score || b.result.profit - a.result.profit ||
    a.product.name.localeCompare(b.product.name))[0];
}

const demoQuality = [
  {
    deliveryDays: { min: 15, max: 27, url: null },
    reviews: { rating: 4.3, count: 12, url: null },
    sample: { available: false, note: 'Pavyzdžiai nesiunčiami.', url: null },
    policy: { defectRemedy: true, returnsAccepted: false, note: 'Brokas keičiamas, įprastas grąžinimas nenumatytas.', url: null },
  },
  {
    deliveryDays: { min: 4, max: 8, url: null },
    reviews: { rating: 4.8, count: 120, url: null },
    sample: { available: true, note: 'Galima užsisakyti vieną mokamą pavyzdį.', url: null },
    policy: { defectRemedy: true, returnsAccepted: true, note: 'Brokuota prekė keičiama, grąžinimas priimamas per 14 dienų pagal sąlygas.', url: null },
  },
  null,
];

export function demoOffers(productIndex, sourcing) {
  const suppliers = ['Pavyzdinis A', 'Pavyzdinis B', 'Pavyzdinis C'];
  const listedOffers = productIndex === 0 ? [...new Set(sourcing.quantities)].map(quantity => ({
    supplier: 'Henan Yun Hao Import And Export Co., Ltd.',
    url: 'https://www.alibaba.com/wholesale/drawer-adjustable-divider.html',
    checkedAt: '2026-11-23',
    mode: 'warehouse', quantity, minOrder: 60,
    unitPrice: null, shippingTotal: null, importTotal: null, fulfillmentPerUnit: null,
    note: 'Viešame kataloge rodytas 0,80–0,95 USD intervalas už rinkinį. Tiksli kaina pasirinktam kiekiui ir pristatymo sąlygos nepatvirtintos.',
  })) : [];
  return [...new Set(sourcing.quantities)].flatMap(quantity =>
    suppliers.map((supplier, index) => ({
      supplier, url: null, quality: demoQuality[index], mode: 'warehouse', quantity,
      minOrder: [50, 10, 5][index],
      unitPrice: [3.1, 5.1, 4.5][index] + productIndex * 0.4,
      shippingTotal: [25, 14, null][index],
      importTotal: [12, 9, null][index],
      fulfillmentPerUnit: 4.1,
      note: 'Modeliuojama partija į JAV sandėlį ir išsiuntimas galutiniam pirkėjui.',
    }))).concat(suppliers.map((supplier, index) => ({
    supplier, url: null, quality: demoQuality[index], mode: 'direct', quantity: 1,
    minOrder: [10, 1, 1][index],
    unitPrice: [4.5, 5.4, 4][index] + productIndex * 0.4,
    shippingTotal: [5.1, 5.2, null][index],
    importTotal: [0.7, 0.65, null][index],
    fulfillmentPerUnit: 0,
    note: 'Modeliuojamas vienas siuntinys tiesiai JAV pirkėjui.',
  })), listedOffers);
}
