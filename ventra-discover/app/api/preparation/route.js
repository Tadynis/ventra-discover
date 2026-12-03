import { z } from 'zod';
import { economicsSchema } from '../../../lib/model.js';
import { getResearch, listPreparation, savePreparation } from '../../../lib/store.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const url = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(2048)]);
const draftSchema = z.object({
  id: z.uuid(),
  researchId: z.uuid(),
  productName: z.string().min(1).max(200),
  supplierIndex: z.number().int().min(0).nullable(),
  economics: economicsSchema,
  brand: z.string().trim().max(120),
  audience: z.string().trim().max(500),
  positioning: z.string().trim().max(1500),
  offer: z.string().trim().max(1500),
  visuals: z.string().trim().max(1500),
  pageCopy: z.string().trim().max(4000),
  pageUrl: url,
});
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET() {
  try {
    return json({ drafts: await listPreparation() });
  } catch {
    return json({ error: 'Nepavyko atidaryti prekės paruošimo kortelių.' }, 503);
  }
}

export async function POST(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
      request.headers.get('sec-fetch-site') === 'cross-site') {
    return json({ error: 'Tikimasi vietinės JSON užklausos.' }, 415);
  }
  const body = await request.text();
  if (body.length > 20000) return json({ error: 'Kortelė per ilga.' }, 413);
  const input = draftSchema.safeParse(await Promise.resolve().then(() => JSON.parse(body)).catch(() => null));
  if (!input.success) return json({ error: 'Patikrinkite kortelės duomenis ir puslapio nuorodą.' }, 400);

  try {
    const source = await getResearch(input.data.researchId);
    const product = source?.products.find(item => item.name === input.data.productName);
    if (!product) return json({ error: 'Pradinis tyrimas arba produktas nerastas.' }, 404);
    const offers = Array.isArray(product.offers) ? product.offers : [];
    const supplier = input.data.supplierIndex === null ? null : offers[input.data.supplierIndex];
    if (supplier === undefined) return json({ error: 'Pasirinktas tiekėjo pasiūlymas nerastas.' }, 400);
    const draft = { ...input.data, supplier, researchMode: source.input.mode, updatedAt: new Date().toISOString() };
    await savePreparation(draft);
    return json({ draft });
  } catch {
    return json({ error: 'Nepavyko išsaugoti prekės paruošimo kortelės.' }, 503);
  }
}
