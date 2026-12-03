'use client';

import { useEffect, useState } from 'react';
import Preparation, { newPreparation } from './preparation.js';
import { calculate, rank, score } from '../lib/model.js';
import { marketTop, retailer } from '../lib/demand.js';
import { compareOffers, profitableTestOffers, sourcingDecision } from '../lib/suppliers.js';

const defaultBrief = 'Lengvi namų organizavimo ir kasdienės priežiūros produktai mažai JAV e. parduotuvei.';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat('lt-LT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Vilnius' });
const percentage = value => value === null ? '—' : value.toFixed(1) + ' %';
const fields = {
  price: 'Pardavimo kaina', cost: 'Pirkimo savikaina', shipping: 'Siuntimas ir logistika',
  fees: 'Platformos ir mokėjimo mokesčiai', ads: 'Reklama / užsakymui',
  returns: 'Grąžinimų rezervas', fixed: 'Fiksuotas biudžetas', units: 'Pardavimų kiekis',
};
const runLabel = run => run.input.mode === 'live' ? 'Paieška internete' : 'Pavyzdinis tyrimas';

function Metric({ label, children }) {
  return <div className="metric"><span>{label}</span><strong>{children}</strong></div>;
}

function SupplierFact({ fact, children }) {
  if (!fact) return <span className="muted">Nepatvirtinta</span>;
  return <>{children}{fact.url && <> · <a href={fact.url} target="_blank" rel="noopener noreferrer">Šaltinis</a></>}</>;
}

function SupplierQuality({ quality }) {
  const { deliveryDays, reviews, sample, policy } = quality ?? {};
  return <dl className="supplier-quality">
    <dt>Pristatymas</dt><dd><SupplierFact fact={deliveryDays}>{deliveryDays && (deliveryDays.min === deliveryDays.max
      ? deliveryDays.max : deliveryDays.min + '–' + deliveryDays.max)} kalendorinių d.</SupplierFact></dd>
    <dt>Tiekėjo atsiliepimai</dt><dd><SupplierFact fact={reviews}>{reviews?.rating} / 5 ({reviews?.count})</SupplierFact></dd>
    <dt>Pavyzdys</dt><dd><SupplierFact fact={sample}>{sample?.available ? 'Galimas' : 'Negalimas'}{sample && ' · ' + sample.note}</SupplierFact></dd>
    <dt>Brokas ir grąžinimas</dt><dd><SupplierFact fact={policy}>{policy?.note}</SupplierFact></dd>
  </dl>;
}

async function api(options) {
  const response = await fetch('/api/research', { cache: 'no-store', ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export default function Dashboard() {
  const [settings, setSettings] = useState(null);
  const [history, setHistory] = useState([]);
  const [run, setRun] = useState(null);
  const [selected, setSelected] = useState('');
  const [edits, setEdits] = useState({});
  const [view, setView] = useState('research');
  const [draft, setDraft] = useState(null);
  const [delivery, setDelivery] = useState('first');
  const [mode, setMode] = useState('demo');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api().then(data => {
      if (!active) return;
      setSettings(data);
      setHistory(data.history);
      if (data.history[0]) openRun(data.history[0]);
    }).catch(problem => active && setError(problem.message));
    return () => { active = false; };
  }, []);

  function openRun(result) {
    setRun(result);
    setSelected(marketTop(result.products)[0]?.product.name || result.products[0]?.name || '');
    setEdits({});
    setDelivery('first');
    setView('research');
  }

  async function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const input = {
      mode,
      sourcing: { zip: String(values.get('zip')).trim(), quantities: [Number(values.get('firstLot')), Number(values.get('secondLot'))] },
      brief: mode === 'demo' ? defaultBrief : String(values.get('brief')),
      priceCap: Number(values.get('priceCap')), fixed: Number(values.get('fixed')), units: Number(values.get('units')),
    };
    if (mode === 'live' && !window.confirm('Šis tyrimas naudos „OpenAI“ API kreditus. Tęsti?')) return;
    setBusy(true);
    setError('');
    try {
      const { run: result } = await api({
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      });
      setHistory(previous => [result, ...previous].slice(0, 100));
      openRun(result);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  const products = rank((run?.products || []).map(product => ({
    ...product, economics: { ...product.economics, ...edits[product.name] },
  })));
  const market = marketTop(products);
  const sourcedProducts = market.map(({ product, points }) => ({ ...product, demand: points }));
  const previousResearch = products.length > 0 && products.every(item => !item.marketCheckedAt);
  const top = (previousResearch ? products : rank(sourcedProducts)).slice(0, 5);
  const product = [...sourcedProducts, ...products].find(item => item.name === selected);
  const economics = product && calculate(product.economics);
  const sourcing = run?.input.sourcing;
  const simulated = run?.input.mode === 'demo';
  const scenario = sourcing && {
    mode: delivery === 'direct' ? 'direct' : 'warehouse',
    quantity: delivery === 'direct' ? 1 : sourcing.quantities[delivery === 'second' ? 1 : 0],
  };
  const decision = scenario && !previousResearch && sourcingDecision(top, scenario, simulated);
  const offers = scenario && product ? compareOffers(product.offers, scenario, simulated) : [];
  const cheapest = offers.find(offer => offer.delivered !== null);
  const bestTestOffer = scenario && product ? profitableTestOffers(product, scenario, simulated)[0]?.offer : undefined;
  const chosen = decision?.product;
  const aslBrief = decision && [
    'ASL reklamos testas · JAV',
    chosen.name,
    'Tiekėjas — ' + decision.offer.supplier + (decision.offer.url ? ' · ' + decision.offer.url : ''),
    'Pristatymas — iki ' + decision.offer.quality.deliveryDays.max + ' kalendorinių d.',
    'Pavyzdys — ' + decision.offer.quality.sample.note,
    'Kampanijos kryptis — ' + chosen.demandNote,
    'Prieš kuriant reklamą — ' + chosen.action,
    'Patikrinti prieš skelbiant — ' + chosen.riskNote,
    'Modeliuota pardavimo kaina — ' + usd.format(chosen.economics.price),
    'Reklamos riba vienam užsakymui prieš fiksuotas išlaidas — ' + usd.format(decision.result.maxCpa),
  ].join('\n');

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brandmark" aria-hidden="true">V</span><div>Ventra <b>Discover</b></div></div>
      <nav aria-label="Darbo sritys">
        <button type="button" aria-current={view === 'research' ? 'page' : undefined} onClick={() => setView('research')}>Tyrimų skydelis</button>
        <button type="button" aria-current={view === 'history' ? 'page' : undefined} onClick={() => setView('history')}>Tyrimų istorija <span>{history.length}</span></button>
        <button type="button" aria-current={view === 'preparation' ? 'page' : undefined} onClick={() => setView('preparation')}>Prekės paruošimas</button>
      </nav>
      <div className="connection"><i /> {settings ? settings.storage + ' · ' + (settings.live ? 'DI paruoštas' : 'Pavyzdinis režimas') : 'Tikrinama saugykla'}</div>
    </aside>
    <main>
      <header><span className="market">JAV rinka · USD</span>
        <h1>{view === 'preparation' ? 'Prekės paruošimas' : view === 'history' ? 'Tyrimų istorija' : 'Produktų tyrimai'}</h1>
        <p>{view === 'preparation' ? 'Paruoškite pasiūlymą, vizualus ir pardavimo puslapį.' : view === 'history' ? 'Atidarykite išsaugotą tyrimą ir peržiūrėkite jo prielaidas.' : 'Palyginkite paklausą, konkurenciją ir vieno užsakymo ekonomiką.'}</p>
      </header>
      {error && <p role="alert" className="error">{error}</p>}
      {view === 'preparation' ? <Preparation draft={draft} setDraft={setDraft} history={history} openRun={openRun} /> : view === 'history' ? <section className="panel">
        <h2>Išsaugoti tyrimai</h2>
        {!history.length && <p className="muted">Išsaugotų tyrimų dar nėra.</p>}
        {history.map(item => <button type="button" className="history-row" key={item.id} onClick={() => openRun(item)}>
          <strong>{item.input.brief}</strong><span>{runLabel(item)} · {date.format(new Date(item.createdAt))}</span>
        </button>)}
      </section> : <>
        <section className="panel">
          <h2>Naujas tyrimas</h2>
          <form onSubmit={submit}>
            <label>Tyrimo režimas<select value={mode} onChange={event => setMode(event.target.value)}>
              <option value="demo">Pavyzdinis katalogas</option>
              <option value="live" disabled={!settings?.live}>DI paieška internete{!settings?.live && ' · išjungta'}</option>
            </select></label>
            {mode === 'live' ? <label>Tyrimo klausimas<textarea name="brief" required minLength={3} maxLength={600} defaultValue={defaultBrief} /></label>
              : <p className="muted">Demonstracijoje naudojamas šešių kandidatų katalogas su išsaugotais JAV mažmenininkų signalais ir modeliuojamomis tiekimo kainomis.</p>}
            <div className="form-grid">
              <label>Kainos riba (USD)<input name="priceCap" type="number" required min="5" max="1000" step="0.01" defaultValue="40" /></label>
              <label>Fiksuotas biudžetas (USD)<input name="fixed" type="number" required min="0" max="100000" step="0.01" defaultValue="100" /></label>
              <label>Planuojami pardavimai<input name="units" type="number" required min="1" max="100000" defaultValue="50" /></label>
            </div>
            <div className="form-grid">
              <label>JAV pristatymo ZIP kodas<input name="zip" required inputMode="numeric" pattern="[0-9]{5}" defaultValue="90001" /></label>
              <label>Maža partija (vnt.)<input name="firstLot" type="number" min="1" max="100000" defaultValue="10" required /></label>
              <label>Didesnė partija (vnt.)<input name="secondLot" type="number" min="1" max="100000" defaultValue="100" required /></label>
            </div>
            <button className="primary" disabled={busy || !settings}>{busy ? 'Tyrimas vyksta…' : 'Pradėti tyrimą'}</button>
          </form>
        </section>
        {run && <section className="panel market-results">
          <h2>JAV paklausos TOP 10</h2>
          <p className="muted">Reitingas apima šiame tyrime rastus kandidatus. Balas jungia viešus prekybininkų signalus ir papildomą taškų svorį už nepriklausomus prekybininkus. Kiekiai taikomi konkretiems pasiūlymams.</p>
          {market.length ? <div className="table-wrap"><table>
            <thead><tr><th>Produktas</th><th>Paklausos balas</th><th>Prekybininkai</th><th>Stebėti signalai</th></tr></thead>
            <tbody>{market.map(({ product: item, points, sourceCount }) => <tr key={item.name}>
              <th scope="row"><button type="button" onClick={() => setSelected(item.name)}>{item.name}</button></th>
              <td><b className="score">{points}</b></td>
              <td>{sourceCount}{sourceCount === 1 && <div className="muted">Vienas šaltinis</div>}</td>
              <td><ul className="evidence">{item.marketSignals.map((signal, index) => <li key={index}>
                {signal.detail} <a href={signal.url} target="_blank" rel="noopener noreferrer">{retailer(signal.url)}</a>
              </li>)}</ul><small className="muted">Peržiūrėta {item.marketCheckedAt}</small></td>
            </tr>)}</tbody>
          </table></div> : <p>Šiame tyrime nėra tinkamų paklausos signalų. Paleiskite naują tyrimą.</p>}
          {products.length > market.length && <p className="muted">Kandidatų be tinkamų paklausos signalų: {products.length - market.length}.</p>}
        </section>}
        {run && top.length > 0 && <section className="panel results">
          <div className="section-head"><div><h2>TOP 5 pagal verslo potencialą</h2>{previousResearch && <p className="muted">Ankstesnio tyrimo reitingas. Paklausos TOP signalai šiame tyrime nesaugoti.</p>}<p className="muted">{runLabel(run)} · {date.format(new Date(run.createdAt))}</p></div>
            <span className="pill">0–100 balų</span></div>
          <div className="table-wrap"><table>
            <thead><tr><th>Produktas</th><th>Balas</th><th>Paklausa</th><th>Konkurencija</th><th>Marža po kintamų sąnaudų</th></tr></thead>
            <tbody>{top.map(item => <tr key={item.name} className={selected === item.name ? 'selected' : ''}>
              <th scope="row"><button type="button" onClick={() => setSelected(item.name)} aria-pressed={selected === item.name}>{item.name}</button></th>
              <td><b className="score">{score(item)}</b></td><td>{item.demand}</td><td>{item.competition}</td>
              <td>{percentage(calculate(item.economics).margin)}</td>
            </tr>)}</tbody>
          </table></div>
          <p className="muted">Įverčių svoriai — paklausa 30 %, mažesnė konkurencija 20 %, marža 35 %, mažesnė rizika 15 %. Maržos dalis pasiekia maksimumą ties 40 %.</p>
        </section>}
        {run && <section className="panel">
          <h2>Tiekėjų palyginimas ir ASL testas</h2>
          {!scenario ? <p className="muted">Šis tyrimas sukurtas anksčiau. Paleiskite naują tyrimą su pristatymo ZIP kodu.</p> : <>
            <label>Pristatymo scenarijus<select value={delivery} onChange={event => setDelivery(event.target.value)}>
              <option value="first">Į JAV sandėlį · {sourcing.quantities[0]} vnt.</option>
              <option value="second">Į JAV sandėlį · {sourcing.quantities[1]} vnt.</option>
              <option value="direct">Tiesiai JAV klientui · 1 vnt. viename siuntinyje</option>
            </select></label>
            <p className="muted">ZIP {sourcing.zip}. Į vieneto kainą įeina prekė, siuntimas, importo sąnaudos ir, jei taikoma, išsiuntimas iš sandėlio klientui.</p>
            {simulated && <p className="muted">Pavyzdiniai tiekėjai ir tarifai skirti skaičiavimui išbandyti. Atskirai pateikta viešo skelbimo informacija, jei prieinama.</p>}
            {decision ? <>
              <h3>{simulated ? 'Pavyzdinis ASL kandidatas' : 'ASL testo kandidatas'} · {chosen.name}</h3>
              <p>{decision.offer.supplier} · {usd.format(decision.offer.delivered)} / vnt. su pristatymu · {usd.format(decision.result.profit)} modeliuojamas pelnas.</p>
              <p className="muted">Kiekvienam produktui palyginami pelningi tiekėjų pasiūlymai su visais keturiais patikimumo kriterijais. Tarp TOP 5 pirmauja produktas su aukščiausiu perskaičiuotu verslo balu. Sandėlio scenarijuje pelnas skaičiuojamas pardavus visą partiją.</p>
              <button type="button" className="primary" onClick={() => setSelected(chosen.name)}>Rodyti kandidato tiekėjus</button>
              <details><summary>ASL testo užduotis kopijavimui</summary><textarea readOnly value={aslBrief} rows={7} onFocus={event => event.target.select()} /></details>
            </> : <p><strong>ASL kandidato kol kas nėra.</strong> Kandidatui reikia paklausos signalo, pilnos tiekimo kainos, duomenų apie visus keturis tiekėjo kriterijus ir teigiamo prognozuojamo pelno.</p>}
            <h3>{product?.name} · tiekėjai</h3>
            {offers.length > 0 && <>
              <p><strong>Pigiausias:</strong> {cheapest ? cheapest.supplier + ' · ' + usd.format(cheapest.delivered) + ' / vnt.' : 'trūksta pilnos kainos'}</p>
              <p><strong>Tinkamiausias ASL testui:</strong> {bestTestOffer ? bestTestOffer.supplier + ' · ' + bestTestOffer.testScore + ' / 100' : 'trūksta duomenų arba pelningo pasiūlymo'}</p>
              <p className="muted">Tiekėjo testo balas: kaina 40, pristatymo terminas 20, atsiliepimai 15, pavyzdys 10, broko ir grąžinimo sąlygos 15.</p>
            </>}
            {offers.length ? <div className="table-wrap"><table>
              <thead><tr><th>Tiekėjas</th><th>Min. kiekis</th><th>Prekė / vnt.</th><th>Su pristatymu / vnt.</th><th>Būsena ir pastabos</th><th>Tiekėjo kriterijai</th></tr></thead>
              <tbody>{offers.map((offer, index) => <tr key={index}>
                <th scope="row">{offer.url ? <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.supplier}</a> : offer.supplier}{offer.checkedAt && <div className="muted">Peržiūrėta {offer.checkedAt}</div>}</th>
                <td>{offer.minOrder ?? '—'}</td><td>{offer.unitPrice === null ? '—' : usd.format(offer.unitPrice)}</td>
                <td>{offer.delivered === null ? '—' : usd.format(offer.delivered)}</td>
                <td><strong>{offer.status}</strong><div className="muted">{offer.note}</div></td><td><SupplierQuality quality={offer.quality} /></td>
              </tr>)}</tbody>
            </table></div> : <p className="muted">Šiam produktui ir pristatymo scenarijui tiekėjų pasiūlymų nerasta.</p>}
          </>}
        </section>}
        {product && <section className="panel detail">
          <div className="section-head"><h2>{product.name}</h2><span className="pill">{score(product)} / 100</span></div>
          <button type="button" onClick={() => {
            const next = newPreparation(run, product);
            const index = (product.offers ?? []).findIndex(offer => offer === bestTestOffer ||
              (bestTestOffer && offer.url === bestTestOffer.url && offer.quantity === bestTestOffer.quantity && offer.mode === bestTestOffer.mode));
            next.supplierIndex = index < 0 ? null : index;
            setDraft(next);
            setView('preparation');
          }}>Paruošti prekę</button>
          <div className="signals">
            <Metric label="Paklausos įvertis">{product.demand} / 100</Metric>
            <Metric label="Konkurencijos įvertis">{product.competition} / 100</Metric>
            <Metric label="Rizikos įvertis">{product.risk} / 100</Metric>
          </div>
          <dl className="notes">
            <div><dt>Paklausa</dt><dd>{product.demandNote}</dd></div>
            <div><dt>Konkurencija</dt><dd>{product.competitionNote}</dd></div>
            <div><dt>Rizika</dt><dd>{product.riskNote}</dd></div>
            <div><dt>Ką patikrinti prieš investuojant</dt><dd>{product.action}</dd></div>
          </dl>
          <h3>Rinkos šaltiniai</h3>
          {product.evidence.length ? <ul className="evidence">{product.evidence.map((item, index) => <li key={index}>
            {item.claim} <a href={item.url} target="_blank" rel="noopener noreferrer">Atverti šaltinį</a>
          </li>)}</ul> : <p className="muted">Šiam produktui nėra pridėtų šaltinių. Įžvalgos yra hipotezės.</p>}
          <h3>Pelningumo skaičiuoklė (USD)</h3>
          <p className="muted">Kainos, sąnaudos ir pardavimų kiekis yra scenarijaus prielaidos. Pakeitimai perskaičiuoja reitingą ir galioja iki tyrimo uždarymo.</p>
          <div className="form-grid calc">{Object.entries(fields).map(([key, label]) => <label key={run.id + product.name + key}>{label}
            <input type="number" min={key === 'price' ? '0.01' : 0} max="1000000" step={key === 'units' ? 1 : 0.01}
              defaultValue={product.economics[key]} onBlur={event => {
                if (!event.target.validity.valid || event.target.value === '') event.target.value = product.economics[key];
              }} onChange={event => {
                const field = event.target;
                if (!field.validity.valid || field.value === '') return;
                setEdits(previous => ({ ...previous, [product.name]: { ...previous[product.name], [key]: field.valueAsNumber } }));
              }} />
          </label>)}</div>
          <div className="output">
            <Metric label="Bendroji marža">{percentage(economics.grossMargin)}</Metric>
            <Metric label="Marža po kintamų sąnaudų">{percentage(economics.margin)}</Metric>
            <Metric label="Likutis iš užsakymo">{usd.format(economics.contribution)}</Metric>
            <Metric label="Lūžio taškas">{economics.breakEven === null ? 'Nepasiekiamas' : economics.breakEven + ' vnt.'}</Metric>
            <Metric label="Scenarijaus pelnas prieš mokesčius">{usd.format(economics.profit)}</Metric>
            <Metric label="Reklamos riba / užsakymui">{economics.maxCpa < 0 ? 'Nėra' : usd.format(economics.maxCpa)}</Metric>
          </div>
          <p className="muted">Reklamos riba apskaičiuota prieš fiksuotas išlaidas. Pelno scenarijus jas įtraukia.</p>
        </section>}
      </>}
    </main>
  </div>;
}
