import { randomUUID } from 'node:crypto';
import { discover, liveEnabled } from '../../../lib/agent.js';
import { demoProducts } from '../../../lib/demo.js';
import { sourcingSchema } from '../../../lib/suppliers.js';
import { rank, requestSchema } from '../../../lib/model.js';
import { listResearch, saveResearch, storageKind } from '../../../lib/store.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
let liveRunning = false;

export async function GET() {
  try {
    return json({ history: await listResearch(), live: liveEnabled(), storage: storageKind() });
  } catch {
    return json({ error: 'Nepavyko atidaryti tyrimų istorijos. Patikrinkite duomenų bazės konfigūraciją.' }, 503);
  }
}

export async function POST(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
      request.headers.get('sec-fetch-site') === 'cross-site') {
    return json({ error: 'Tikimasi vietinės JSON užklausos.' }, 415);
  }
  const body = await request.text();
  if (body.length > 8192) return json({ error: 'Užklausa per ilga.' }, 413);
  const input = requestSchema.extend({ sourcing: sourcingSchema.optional() }).safeParse(await Promise.resolve().then(() => JSON.parse(body)).catch(() => null));
  if (!input.success) return json({ error: 'Patikrinkite tyrimo klausimą, kainą, biudžetą ir kiekį.' }, 400);
  const live = input.data.mode === 'live';
  if (live && !liveEnabled()) return json({ error: 'Gyvas tyrimas dar neįjungtas.' }, 403);
  if (live && liveRunning) return json({ error: 'Vienas gyvas tyrimas jau vyksta.' }, 409);
  if (live) liveRunning = true;
  try {
    const products = live ? await discover(input.data) : demoProducts(input.data);
    const run = { id: randomUUID(), createdAt: new Date().toISOString(), input: input.data, products: rank(products) };
    await saveResearch(run);
    return json({ run }, 201);
  } catch (error) {
    if (error.name === 'ZodError' && Array.isArray(error.issues)) {
      console.error('Ventra research failed', error.name, error.issues.map(({ path, code }) => ({ path, code })));
      return json({ error: 'DI paieška negrąžino tinkamų produktų duomenų. Bandykite pakartoti tyrimą.' }, 502);
    }
    console.error('Ventra research failed', error.name, /^OpenAI HTTP \d+$/.test(error.message) ? error.message : '');
    return json({ error: 'Tyrimo nepavyko užbaigti arba išsaugoti. Patikrinkite paslaugų konfigūraciją ir bandykite dar kartą.' }, 502);
  } finally {
    if (live) liveRunning = false;
  }
}
