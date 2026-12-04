import { useEffect, useState } from 'react';
import { calculate } from '../lib/model.js';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const fields = [
  ['brand', 'Prekės ženklo pavadinimas ir kryptis', 120],
  ['audience', 'Kam skirta prekė', 500],
  ['positioning', 'Pozicionavimas ir pagrindinė nauda', 1500],
  ['offer', 'Pirkėjo pasiūlymas ir kas įeina į rinkinį', 1500],
  ['visuals', 'Vizualų ir pakuotės užduotis', 1500],
  ['pageCopy', 'Pardavimo puslapio tekstas', 4000],
];

export function newPreparation(run, product) {
  return {
    ...Object.fromEntries(fields.map(([key]) => [key, ''])),
    id: crypto.randomUUID(),
    researchId: run.id,
    researchMode: run.input.mode,
    productName: product.name,
    economics: product.economics,
    supplierIndex: null,
    pageUrl: '',
  };
}

async function request(options) {
  const response = await fetch('/api/preparation', { cache: 'no-store', ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export default function Preparation({ draft, setDraft, history, openRun }) {
  const [drafts, setDrafts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    request().then(result => active && setDrafts(result.drafts))
      .catch(problem => active && setError(problem.message));
    return () => { active = false; };
  }, []);

  const source = history.find(item => item.id === draft?.researchId);
  const offers = source?.products.find(item => item.name === draft?.productName)?.offers ?? [];
  const supplier = draft?.supplierIndex == null ? null : offers[draft.supplierIndex] ?? draft.supplier;
  const economics = draft && calculate(draft.economics);
  const update = (key, value) => {
    setNotice('');
    setDraft(current => ({ ...current, [key]: value }));
  };

  async function generate() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { generated } = await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, generate: true }),
      });
      setDraft(current => {
        if (current?.id !== draft.id) return current;
        const emptyFields = Object.entries(generated).filter(([key]) => !current[key]?.trim());
        return { ...current, ...Object.fromEntries(emptyFields) };
      });
      setNotice('DI papildė tuščius laukus. Peržiūrėkite ir išsaugokite kortelę.');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { draft: saved } = await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      setDraft(saved);
      setDrafts(items => [saved, ...items.filter(item => item.id !== saved.id)]);
      setNotice('Kortelė išsaugota.');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {error && <p role="alert" className="error">{error}</p>}
    <section className="panel">
      <h2>Išsaugotos kortelės</h2>
      {!drafts.length && <p className="muted">Tyrimo produkto kortelėje pasirinkite „Paruošti prekę“.</p>}
      {drafts.map(item => <button className="history-row" type="button" disabled={busy} key={item.id}
        onClick={() => { setDraft(item); setNotice(''); }}>
        <strong>{item.productName}</strong><span>{item.pageUrl ? 'Pardavimo puslapis pridėtas' : 'Ruošiama'}</span>
      </button>)}
    </section>
    {draft && <section className="panel">
      <h2>{draft.productName}</h2>
      {source && <button type="button" disabled={busy} onClick={() => openRun(source)}>Atidaryti pradinį tyrimą</button>}
      <p className="muted">{draft.researchMode === 'demo' ? 'Pavyzdinio tyrimo scenarijus' : 'Tyrimo ekonomikos scenarijus'} ·
        Pardavimo kaina {usd.format(draft.economics.price)} · Reklamos riba užsakymui {usd.format(Math.max(0, economics.maxCpa))}
      </p>
      <form onSubmit={save}>
        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          {offers.length ? <label>Tiekėjo pasiūlymas
            <select value={draft.supplierIndex ?? ''} onChange={event => update('supplierIndex', event.target.value === '' ? null : Number(event.target.value))}>
              <option value="">Pasirinkti vėliau</option>
              {offers.map((offer, index) => <option value={index} key={index}>
                {offer.supplier} · {offer.mode === 'direct' ? 'Tiesiogiai pirkėjui' : 'Į sandėlį'} · {offer.quantity} vnt.
              </option>)}
            </select>
          </label> : <p className="muted">{supplier?.supplier ?? 'Tyrime tiekėjo pasiūlymų nėra.'}</p>}
          {supplier?.url && <p><a href={supplier.url} target="_blank" rel="noopener noreferrer">Atidaryti tiekėjo pasiūlymą</a></p>}
          <button type="button" disabled={fields.every(([key]) => draft[key]?.trim())}
            onClick={generate}>Sugeneruoti prekės pasiūlymą</button>
          <p className="muted">DI užpildo tuščius laukus anglų kalba JAV rinkai.</p>
          {fields.map(([key, label, max]) => <label key={key}>{label}
            <textarea maxLength={max} value={draft[key]} onChange={event => update(key, event.target.value)} />
          </label>)}
          <label>Pardavimo puslapio nuoroda
            <input type="url" maxLength={2048} value={draft.pageUrl} onChange={event => update('pageUrl', event.target.value)} />
          </label>
          <button type="submit">{busy ? 'Saugoma…' : 'Išsaugoti kortelę'}</button>
        </fieldset>
      </form>
      {draft.pageUrl && draft.positioning && draft.offer && <button type="button" disabled={busy} onClick={async () => {
        const brief = [
          draft.productName, draft.brand, draft.audience, draft.positioning,
          draft.offer, draft.visuals, 'Pardavimo puslapis — ' + draft.pageUrl,
          'Scenarijaus kaina — ' + usd.format(draft.economics.price),
        ].filter(Boolean).join('\n');
        try {
          await navigator.clipboard.writeText(brief);
          setNotice('ASL užduotis nukopijuota.');
        } catch {
          setError('Nepavyko nukopijuoti ASL užduoties.');
        }
      }}>Kopijuoti užduotį ASL</button>}
      {notice && <p role="status">{notice}</p>}
    </section>}
  </>;
}
