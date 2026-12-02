# Ventra Discover V1

Privatus JAV rinkos produktų tyrimų skydelis lietuvių kalba. Reikia Node.js 22.13 arba naujesnio.

## Vietinė peržiūra

Išskleidę ZIP, projekto kataloge paleiskite:

```sh
npm ci
npm run dev
```

Atverkite [http://127.0.0.1:3000](http://127.0.0.1:3000) ir paspauskite **Pradėti tyrimą**. Serveris pagal numatytuosius nustatymus pasiekiamas tik tame pačiame įrenginyje. Pavyzdinį režimą galima naudoti iškart. Trys katalogo pozicijos turi nuorodas į stebėtas JAV mažmeninės rinkos kainas ar prekybininko rodiklius. Savikaina, reklamos kaina, pardavimo apimtis ir 0–100 balų įverčiai yra scenarijaus prielaidos.

## Integracijos

Nukopijuokite `.env.example` į `.env.local`. Laikykite raktus tik šioje vietinėje konfigūracijoje arba pasirinktoje slaptoje serverio konfigūracijoje.

- **Supabase.** Privačiame projekte įvykdykite `supabase/001_ventra_research.sql` ir nustatykite `SUPABASE_URL`, `SUPABASE_SECRET_KEY` bei `VENTRA_PASSWORD`. Data API turi būti įjungta. Nustatant duomenų bazę po vietinių bandymų, vietinė SQLite istorija lieka `.data/ventra.sqlite`, o „Supabase“ rodoma atskira istorija.
- **OpenAI.** Nustatykite `OPENAI_API_KEY` ir bent 16 simbolių `VENTRA_PASSWORD`. Gavę patvirtinimą išlaidoms, nustatykite `VENTRA_ENABLE_LIVE=true` ir perkraukite serverį. Modelį galima keisti per `OPENAI_MODEL`. Pasirinkus paiešką skydelyje, kiekvienam tyrimui prašoma patvirtinimo naudoti API kreditus. Vartotojo vardas prisijungimui yra `ventra`.
- **n8n.** V1 tyrimas pradedamas skydelyje ir vykdomas „Next.js“ serveryje. n8n šiam procesui nereikalingas.

Nuotolinei privačiai prieigai būtinas HTTPS ir slaptažodis. Raktai nesiunčiami į naršyklę. Programos konfigūracija skirta vienam savininkui.

## Rezultatų interpretavimas

DI agentas naudoja „OpenAI Responses API“ su interneto paieška ir grąžina 5–8 kandidatus. Nuorodos rodomos, kai jos sutampa su paieškos atsakyme pateiktomis nuorodomis. DI santraukas ir įverčius reikia sutikrinti su šaltiniais. Viešo prekybininko rodikliai taikomi jo sąrašui. Paklausos, konkurencijos ir rizikos balai yra įverčiai, pateikiami greta šaltinių. Geriausi penki produktai rūšiuojami pagal svertinį 0–100 balą.

Bendroji marža atima savikainą ir logistiką. Likutis iš užsakymo papildomai atima platformos mokesčius, reklamą bei grąžinimų rezervą. Scenarijaus pelnas prieš mokesčius padaugina likutį iš pardavimų kiekio ir atima fiksuotas išlaidas. Lūžio taškas apvalinamas aukštyn iki sveiko pardavimų skaičiaus. Skaičiuoklės pakeitimai perskaičiuoja atvertą scenarijų. Istorijoje saugomas pradinis tyrimas.

## Patikra

```sh
npm test
npm run build
npm start
```

Testai apima skaičiavimus, TOP 5, paieškos atsakymo validavimą, SQLite istoriją ir „Supabase“ REST sutartį su imitaciniu atsakymu.

## Tiekėjai ir ASL

Naujam tyrimui įveskite JAV ZIP kodą ir du partijos kiekius. Skydelis palygina šias partijas į JAV sandėlį ir vieno vieneto siuntą tiesiai klientui. Prie prekės kainos pridedama vienetui tenkanti siuntimo ir importo dalis bei išsiuntimo iš sandėlio kaina. Nepilni pasiūlymai rodomi atskirai ir nekonkuruoja dėl mažiausios kainos. DI surinktą kainą prieš užsakymą reikia sutikrinti su šaltiniu.

ASL kandidatas atrenkamas iš TOP 5 pagal perskaičiuotą balą, kai tiekimo kainos pilnos, o prognozuojamas pelnas teigiamas. Sandėlio scenarijuje daroma prielaida, kad bus parduota visa partija. Tiesioginio pristatymo scenarijuje pelnui taikomas tyrimo pardavimų planas. Paruošta ASL užduotis kopijuojama iš skydelio.

ZIP viršuje esantis „Atidaryti-Ventra.html“ yra demonstracija be diegimo. Gyva paieška vykdoma serveryje, kai sukonfigūruoti ir įjungti „OpenAI“ raktai. Demonstracijoje palyginimui pateikiami modeliuojami tarifai; viešas skelbimas su nepatvirtintu pristatymu rodomas kaip nepilnas.

## JAV paklausos TOP 10

Paklausos reitinge lyginami tyrimo kandidatai, turintys bent vieną viešą JAV prekybininko signalą. Rodomi pirkimų per mėnesį slenksčiai, prekės bestselerio žyma arba tiesiogiai paskelbta kategorijos pozicija. Tas pats prekybininkas skaičiuojamas vieną kartą. Balui naudojamas stipriausias signalas (mėnesiniai pirkimai vertinami logaritmiškai, bestselerio žyma verta 55, kategorijos pozicija vertinama pagal vietą), papildant 8 taškais už kiekvieną kitą prekybininką iki dviejų. Balas yra palyginamasis signalas. Jis nepateikia JAV pardavimų sumos. Automatiniam TOP 5 ir ASL kandidato pasirinkimui naudojami tik paklausos reitingo produktai. Ankstesnių tyrimų TOP 5 galima peržiūrėti istorijoje.

Demonstracijoje rodomi fiksuoti vieši signalai iš „Target“ ir „Walmart“, o tiekimo sąnaudos modeliuojamos. Gyvame tyrime interneto paieška apdoroja naujus rezultatus. Jei randama mažiau nei 10 tinkamai pagrįstų kandidatų, sąrašas trumpesnis.

### Tiekėjų patikimumas

Skydelyje atskirai parodomi pigiausias pristatytas pasiūlymas ir tinkamiausias pelningas pasiūlymas ASL testui. Tiekėjo balą sudaro kaina (40), pristatymas (20, skaičiuojama pagal paskutinę termino dieną), tiekėjo įvertinimas ir atsiliepimų skaičius (15), galimybė gauti pavyzdį (10), broko sprendimas ir įprastas grąžinimas (15). Nežinomos sąlygos rodomos kaip nepatvirtintos. ASL atrankai reikia visų keturių kriterijų duomenų ir teigiamo scenarijaus pelno. Gyvos paieškos kriterijai turi būti susieti su paieškos šaltiniu, demonstracijos tiekėjų kriterijai modeliuojami.
