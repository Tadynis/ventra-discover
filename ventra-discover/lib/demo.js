import { marketSnapshot, snapshotDate } from './market-snapshot.js';
import { demoOffers } from './suppliers.js';

const catalog = [
  ['Reguliuojami stalčių skirtukai', 24, 5.8, 3.9, 76, 72, 24, 'Nuomojamuose būstuose ir mažose erdvėse verta tikrinti organizavimo poreikį.', '„Target“ siūlo kelių medžiagų ir kainų variantus.', 'Netinkamo ilgio skirtukai didintų grąžinimus.', 'Palyginti tris dydžius ir prašyti tiekėjo kainos su pristatymu.', [{ claim: '„Target“ nurodo 24 USD už keturių reguliuojamų „Brightroom“ skirtukų rinkinį.', url: 'https://www.target.com/c/drawer-dividers-closet-storage-organization-home/brightroom/-/N-2l3vrZq643le5t6vk' }]],
  ['Daugkartinis gyvūnų plaukų volelis', 22, 4.4, 4.2, 78, 80, 31, 'Išbandyti, ar plaukų pašalinimo demonstracija skatina susidomėjimą.', 'Tikėtina gausi vienkartinių ir daugkartinių alternatyvų pasiūla.', 'Veiksmingumas priklauso nuo audinio.', 'Patikrinti veikimą ant sofos, kilimo ir automobilio sėdynės.'],
  ['Kabelių organizavimo rinkinys', 26, 5.2, 4.4, 70, 65, 25, 'Galimas poreikis tvarkant darbo stalą su keliais įrenginiais.', 'Tikėtina konkurencija su kabelių laikikliais ir dėžutėmis.', 'Klijai gali atsiklijuoti ar palikti žymes.', 'Palyginti tvirtinimą prie medžio, metalo ir laminato.'],
  ['Kelioniniai kompresiniai dėklai', 34, 9.8, 5.1, 72, 76, 35, 'Prieš testą patikrinti rankinio bagažo organizavimo sezoniškumą.', 'Tikėtina stipri kelioninių rinkinių konkurencija.', 'Užtrauktukų brokas ir dydžių neatitikimai.', 'Išbandyti užtrauktuką su visiškai užpildytu dėklu.', [
    { claim: '„Target“ rodė 35 USD kainą už septynių „Open Story“ kompresinių dėklų rinkinį.', url: 'https://www.target.com/s/compression%2Btravel%2Bcubes' },
    { claim: '„Target“ kategorijos puslapyje prie šio rinkinio buvo rodoma „4k+ bought in last month“. Tai konkretaus prekybininko rodiklis.', url: 'https://www.target.com/c/packing-cubes-organizers-travel-essentials-accessories-luggage-gear/-/N-qb4ka' },
  ]],
  ['Butelių valymo šepetėlių rinkinys', 19, 3.1, 3.7, 61, 67, 22, 'Tikrinti, ar pirkėjai ieško šepetėlių siauriems dangteliams ir šiaudeliams.', 'Tikėtina mažos kainos vienetinių šepečių konkurencija.', 'Matmenys lemia suderinamumą.', 'Palyginti bent penkių įprastų butelių angų matmenis.', [
    { claim: '„Target“ rodė 9,99 USD kainą už vieną OXO butelių šepetėlį.', url: 'https://www.target.com/s/oxo%2Bwater%2Bbottle%2Bcleaning%2Bset' },
  ]],
  ['Daugkartiniai kabelių dirželiai', 12, 2.4, 3.3, 55, 87, 15, 'Tikrinti paklausą darbo stalams ir kelioniniams priedams.', 'Tikėtina stipri mažos kainos rinkinių konkurencija.', 'Maža užsakymo vertė riboja reklamos biudžetą.', 'Modeliuoti pardavimą kaip priedą prie didesnio užsakymo.'],
];

export function demoProducts({ priceCap, fixed, units, sourcing }) {
  return catalog.map(([name, price, cost, shipping, demand, competition, risk, demandNote,
    competitionNote, riskNote, action, evidence = []], index) => ({
    name, demand, competition, risk, demandNote, competitionNote, riskNote, action, evidence,
    marketSignals: marketSnapshot[name] ?? [],
    marketCheckedAt: snapshotDate,
    offers: sourcing ? demoOffers(index, sourcing) : [],
    economics: { price: Math.min(priceCap, price), cost, shipping, fees: 1.15, ads: 6, returns: 0.85, fixed, units },
  }));
}
