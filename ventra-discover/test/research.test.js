import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { calculate, score, rank, responseSchema } from '../lib/model.js';
import { demoProducts } from '../lib/demo.js';
import { parseResearch } from '../lib/agent.js';
import { listResearch, saveResearch } from '../lib/store.js';

const scenario = { priceCap: 40, fixed: 100, units: 50 };

test('Calculates per-order margins, break-even and profit in USD cents', () => {
  assert.deepEqual(calculate({
    price: 25, cost: 5, shipping: 5, fees: 1, ads: 5, returns: 1, fixed: 100, units: 25,
  }), { gross: 15, grossMargin: 60, contribution: 8, margin: 32, breakEven: 13, profit: 100, maxCpa: 13 });
  const loss = calculate({
    price: 10, cost: 8, shipping: 1, fees: 1, ads: 2, returns: 0, fixed: 25, units: 10,
  });
  assert.equal(loss.breakEven, null);
  assert.equal(loss.profit, -45);
});

test('Produces five ranked recommendations and respects the scenario ceiling', () => {
  const products = demoProducts({ ...scenario, priceCap: 10 });
  assert.equal(responseSchema.safeParse({ products }).success, true);
  const top = rank(products).slice(0, 5);
  assert.equal(top.length, 5);
  assert(top.every(product => product.economics.price <= 10));
  const scores = top.map(score);
  assert(scores.every(value => value >= 0 && value <= 100));
  assert.deepEqual(scores, scores.slice().sort((a, b) => b - a));
});

test('Accepts search evidence only from the provider response and enforces constraints', () => {
  const products = demoProducts(scenario);
  const allowed = products[0].evidence[0].url;
  products[0].evidence.push({ claim: 'Unverified example', url: 'https://example.com/' });
  const message = { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ products }) }] };
  const search = { type: 'web_search_call', status: 'completed', action: { sources: [{ url: allowed }] } };
  assert.deepEqual(parseResearch({ output: [search, message] }, { ...scenario, units: 100 })[0].evidence,
    [products[0].evidence[0]]);
  assert.equal(parseResearch({ output: [search, message] }, { ...scenario, units: 100 })[0].economics.units, 100);
  assert.throws(() => parseResearch({ output: [message] }, scenario));
  assert.throws(() => parseResearch({ output: [search, message] }, { ...scenario, priceCap: 5 }));
});

test('Keeps valid research candidates when another candidate fails validation', () => {
  const [valid, invalid] = demoProducts(scenario);
  const { demand, competition } = valid;
  valid.demand = String(demand);
  valid.competition = String(competition);
  delete valid.economics.fixed;
  delete valid.economics.units;
  invalid.demand = 'unknown';
  const output = [
    { type: 'web_search_call', status: 'completed' },
    { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ products: [invalid, valid] }) }] },
  ];
  const products = parseResearch({ output }, scenario);
  assert.deepEqual(products.map(product => product.name), [valid.name]);
  assert.equal(products[0].demand, demand);
  assert.equal(products[0].competition, competition);
  assert.equal(products[0].economics.fixed, scenario.fixed);
  assert.equal(products[0].economics.units, scenario.units);
});

test('Persists research locally and returns it in newest-first order', async () => {
  const path = mkdtempSync(join(tmpdir(), 'ventra-test-'));
  process.env.VENTRA_DATA_DIR = path;
  try {
    const oldest = { id: 'old', createdAt: '2026-01-01T00:00:00Z' };
    const newest = { id: 'new', createdAt: '2026-01-02T00:00:00Z' };
    await saveResearch(oldest);
    await saveResearch(newest);
    assert.deepEqual(await listResearch(), [newest, oldest]);
  } finally {
    rmSync(path, { recursive: true, force: true });
    delete process.env.VENTRA_DATA_DIR;
  }
});

test('Uses Supabase REST for saving and listing when credentials are configured', async context => {
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
  const run = { id: 'demo', createdAt: '2026-01-01T00:00:00Z' };
  const fetch = context.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url.pathname, '/rest/v1/ventra_research');
    assert.equal(options.headers.apikey, 'sb_secret_test');
    if (options.method === 'POST') {
      assert.deepEqual(JSON.parse(options.body).payload, run);
      return Promise.resolve(new Response(null, { status: 201 }));
    }
    return Promise.resolve(Response.json([{ payload: run }]));
  });
  try {
    await saveResearch(run);
    assert.deepEqual(await listResearch(), [run]);
    assert.equal(fetch.mock.callCount(), 2);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
  }
});

test('Supplier order depends on lot size, shipping and missing costs', async () => {
  const { compareOffers, sourcingDecision } = await import('../lib/suppliers.js');
  const products = demoProducts({ ...scenario, sourcing: { zip: '90001', quantities: [10, 100] } });
  const small = { mode: 'warehouse', quantity: 10 };
  const large = { mode: 'warehouse', quantity: 100 };
  const direct = { mode: 'direct', quantity: 1 };
  assert.equal(compareOffers(products[0].offers, small, true)[0].supplier, 'Pavyzdinis B');
  const largeOffers = compareOffers(products[0].offers, large, true);
  assert.equal(largeOffers[0].supplier, 'Pavyzdinis A');
  assert.equal(largeOffers[0].delivered.toFixed(2), '7.57');
  assert(largeOffers.some(offer => offer.url && offer.status === 'Reikia pasiūlymo'));
  assert.equal(compareOffers(products[0].offers, direct, true)[0].supplier, 'Pavyzdinis B');
  assert.equal(sourcingDecision(products, large, false), undefined);
  assert(sourcingDecision(rank(products).slice(0, 5), large, true)?.result.profit > 0);
});

test('US demand ranks public signals and counts each retailer only once', async () => {
  const { marketTop } = await import('../lib/demand.js');
  const products = demoProducts(scenario);
  const ranked = marketTop(products);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].product.name, 'Kelioniniai kompresiniai dėklai');
  assert.equal(ranked[0].sourceCount, 2);
  ranked[0].product.marketSignals.push({
    ...ranked[0].product.marketSignals[0],
    url: 'https://www.target.com/p/another-option',
  });
  assert.equal(marketTop(products)[0].points, ranked[0].points);
  assert.equal(marketTop(products)[0].sourceCount, 2);
});

test('Supplier test selection can prefer reliability over the cheapest quote', async () => {
  const { compareOffers, profitableTestOffers, rankTestOffers } = await import('../lib/suppliers.js');
  const [product] = demoProducts({ ...scenario, sourcing: { zip: '90001', quantities: [10, 100] } });
  const delivery = { mode: 'warehouse', quantity: 100 };
  const offers = compareOffers(product.offers, delivery, true);
  assert.equal(offers[0].supplier, 'Pavyzdinis A');
  assert.equal(profitableTestOffers(product, delivery, true)[0].offer.supplier, 'Pavyzdinis B');
  assert.deepEqual(rankTestOffers(offers.map(offer => ({ ...offer, quality: undefined }))), []);
});
