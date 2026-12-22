/* Dor Pedi – közös segédek (vendégoldal + Dorina lapja).
   Az időpontokat HELYI idő szerinti 'ÉÉÉÉ-HH-NNTÓÓ:PP' szövegként kezeljük (Budapest),
   így nincs időzóna-csúszás; a szövegek sorrendje = időrend. */
'use strict';

const BEALLITAS = {
  kezelesPerc: 60,          // egy időpont hossza
  lemondasOra: 24,          // eddig mondhatja le a vendég maga
  minElotte: 120,           // ennyi perccel előtte már nem foglalható online
  napokElore: 90,           // ennyi napra előre látja a vendég az időpontokat (amit Dorina megnyit, az látszik)
  nyitasTol: '07:00',       // Dorina rácsa: legkorábbi kezdés
  nyitasIg: '20:00',        // Dorina rácsa: legkésőbbi BEFEJEZÉS
  racsPerc: 30,             // a rács lépésköze
  rendelo: {
    nev: 'Dor Pedi – speciális lábápolás',
    cim: '3000 Hatvan, Hősmagyar u. 4/A',
    dorina: 'Rőczeyné Zólyomi Dorina',
    titulus: 'lábápoló specialista mester',
    telefon: null,          // Dorina adja meg; null = sehol nem jelenik meg
    // Dorina értesítési címe (12-22-én megadta) SZÁNDÉKOSAN nincs itt: a nyilvános kódot bárki olvashatja
    // (levélszemét). Az éles háttérrendszer (Apps Script) beállításában él; a bemutató csak feliratot mutat.
    ertesitesCimzett: 'Dorina postafiókja'
  }
};

/* ---------- dátum, idő ---------- */
const NAPOK = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const HONAPOK = ['január', 'február', 'március', 'április', 'május', 'június', 'július',
  'augusztus', 'szeptember', 'október', 'november', 'december'];
const HONAP_ROVID = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

const ket = n => String(n).padStart(2, '0');
const datumKulcs = d => `${d.getFullYear()}-${ket(d.getMonth() + 1)}-${ket(d.getDate())}`;
const idoKulcs = d => `${datumKulcs(d)}T${ket(d.getHours())}:${ket(d.getMinutes())}`;
function kulcsbol(s) {
  const [d, t = '00:00'] = s.split('T');
  const [y, m, n] = d.split('-').map(Number);
  const [h, p] = t.split(':').map(Number);
  return new Date(y, m - 1, n, h, p);
}
/* Minden időpont BUDAPESTI falióra-idő, bárhol is van a látogató (pl. Angliából foglaló vendég,
   vagy Peter gépe). A most() a budapesti "most"-ot adja olyan Date-ként, amelynek a helyi mezői
   a budapesti értékek - így minden összehasonlítás a rendelő ideje szerint történik. */
const IDOZONA = 'Europe/Budapest';
let _bpForma = null;
try {
  _bpForma = new Intl.DateTimeFormat('en-CA', { timeZone: IDOZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
} catch (e) { /* nagyon régi böngésző: marad a helyi idő */ }
function most() {
  if (!_bpForma) return new Date();
  const p = {};
  for (const x of _bpForma.formatToParts(new Date())) p[x.type] = x.value;
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
}
const percet = (d, perc) => new Date(d.getTime() + perc * 60000);
const napot = (d, nap) => { const x = new Date(d); x.setDate(x.getDate() + nap); return x; };
function hetfoje(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
const nagy = s => s.charAt(0).toUpperCase() + s.slice(1);
/** kijelzéshez: '2026-12-29T09:00' -> '9:00' (magyarosan, vezető nulla nélkül) */
const ora = s => s.slice(11, 16).replace(/^0/, '');

/** "Kedd, december 29." */
function napNeve(d, evvel = false) {
  return `${nagy(NAPOK[d.getDay()])}, ${evvel ? d.getFullYear() + '. ' : ''}${HONAPOK[d.getMonth()]} ${d.getDate()}.`;
}
/** "dec. 29." */
const rovidDatum = d => `${HONAP_ROVID[d.getMonth()]} ${d.getDate()}.`;
/** "Ma" / "Holnap" / null */
function relativNap(d) {
  const ma = datumKulcs(most());
  const k = datumKulcs(d);
  if (k === ma) return 'Ma';
  if (k === datumKulcs(napot(most(), 1))) return 'Holnap';
  return null;
}
/** "kedd, 2026. december 29., 10:00" */
function teljesIdopont(kezd) {
  const d = kulcsbol(kezd);
  return `${NAPOK[d.getDay()]}, ${d.getFullYear()}. ${HONAPOK[d.getMonth()]} ${d.getDate()}., ${ora(kezd)}`;
}
function vegIdo(kezd) { return ora(idoKulcs(percet(kulcsbol(kezd), BEALLITAS.kezelesPerc))); }

/* ---------- szöveg, HTML ---------- */
const vedd = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, gyoker = document) => gyoker.querySelector(sel);
const $$ = (sel, gyoker = document) => [...gyoker.querySelectorAll(sel)];

/* ---------- betűméret (A− / A / A+) ---------- */
const BETUK = [16, 19, 22, 25];
function betuInditas() {
  const tarolt = Number(localStorage.getItem('dorpedi-betu'));
  let i = BETUK.indexOf(tarolt); if (i < 0) i = 1;
  const allit = uj => {
    i = Math.max(0, Math.min(BETUK.length - 1, uj));
    document.documentElement.style.fontSize = BETUK[i] + 'px';
    localStorage.setItem('dorpedi-betu', String(BETUK[i]));
    $('#betu-kisebb').disabled = i === 0;
    $('#betu-nagyobb').disabled = i === BETUK.length - 1;
    $('#betu-alap').setAttribute('aria-pressed', String(i === 1));
  };
  $('#betu-kisebb').addEventListener('click', () => allit(i - 1));
  $('#betu-alap').addEventListener('click', () => allit(1));
  $('#betu-nagyobb').addEventListener('click', () => allit(i + 1));
  allit(i);
}

/* ---------- rövid üzenet, visszavonással ---------- */
let uzenetIdozito = null;
function uzenet(szoveg, gomb = null) {
  const doboz = $('#uzenet');
  doboz.innerHTML = `<p>${vedd(szoveg)}</p>`;
  if (gomb) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = gomb.felirat;
    b.addEventListener('click', () => { doboz.hidden = true; gomb.tedd(); });
    doboz.appendChild(b);
  }
  doboz.hidden = false;
  clearTimeout(uzenetIdozito);
  uzenetIdozito = setTimeout(() => { doboz.hidden = true; }, gomb ? 9000 : 4500);
}

/* ---------- naptárfájl (.ics) ---------- */
function icsLetolt(kezd, nev) {
  // DTSTAMP valódi UTC; a kezdés/vég budapesti falióra-idő TZID-vel (a naptárprogram számolja át)
  const z = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const helyi = d => `${d.getFullYear()}${ket(d.getMonth() + 1)}${ket(d.getDate())}T${ket(d.getHours())}${ket(d.getMinutes())}00`;
  const k = kulcsbol(kezd), v = percet(k, BEALLITAS.kezelesPerc);
  const esc = s => s.replace(/[\\;,]/g, m => '\\' + m);
  const sorok = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dor Pedi//Idopontfoglalo//HU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', `TZID:${IDOZONA}`,
    'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'END:STANDARD',
    'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'END:DAYLIGHT',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${kezd.replace(/\D/g, '')}-${Math.random().toString(36).slice(2, 10)}@dorpedi`,
    `DTSTAMP:${z(new Date())}`, `DTSTART;TZID=${IDOZONA}:${helyi(k)}`, `DTEND;TZID=${IDOZONA}:${helyi(v)}`,
    `SUMMARY:${esc('Dor Pedi – pedikűr' + (nev ? ' (' + nev + ')' : ''))}`,
    `LOCATION:${esc(BEALLITAS.rendelo.cim)}`,
    `DESCRIPTION:${esc('Időpont: ' + BEALLITAS.rendelo.nev + ', ' + BEALLITAS.rendelo.dorina)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Holnap: Dor Pedi', 'TRIGGER:-P1D', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ];
  const blob = new Blob([sorok.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'dorpedi-idopont.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- ellenőrzések ---------- */
const emailJo = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
function telefonJo(s) { const d = s.replace(/\D/g, ''); return /^[0-9+()\/\s.-]+$/.test(s.trim()) && d.length >= 9 && d.length <= 13; }
const GYAKORI_DOMAINEK = ['gmail.com', 'freemail.hu', 'citromail.hu', 'hotmail.com', 'outlook.com', 'outlook.hu',
  'yahoo.com', 'icloud.com', 't-online.hu', 'vipmail.hu', 'invitel.hu', 'live.com', 'indamail.hu', 'upcmail.hu'];
function tavolsag(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
/** Elgépelt e-mail-domain javaslata: "gmial.com" -> "gmail.com" (null, ha nincs gyanú) */
function emailJavaslat(s) {
  const t = s.trim().toLowerCase(), at = t.lastIndexOf('@');
  if (at < 1) return null;
  const dom = t.slice(at + 1);
  if (!dom || GYAKORI_DOMAINEK.includes(dom)) return null;
  let legjobb = null, lt = 3;
  for (const g of GYAKORI_DOMAINEK) { const x = tavolsag(dom, g); if (x < lt) { lt = x; legjobb = g; } }
  return legjobb && lt <= 2 ? t.slice(0, at + 1) + legjobb : null;
}

/* ---------- levelek (ugyanezt a szöveget küldi majd az éles rendszer) ---------- */
const R = BEALLITAS.rendelo;
const LEVEL = {
  visszaigazolas(f, lemondasLink) {
    return {
      kinek: f.email,
      targy: `Időpontfoglalás visszaigazolása – Dor Pedi, ${rovidDatum(kulcsbol(f.kezd))} ${ora(f.kezd)}`,
      html: `<p>Kedves ${vedd(f.nev)}!</p>
<p>Köszönöm a foglalását. Az időpontja:</p>
<p><b>${vedd(nagy(teljesIdopont(f.kezd)))}</b> (kb. ${BEALLITAS.kezelesPerc} perc)<br>${vedd(R.nev)}, ${vedd(R.cim)}</p>
<p>Ha mégsem tud jönni, kérem, mondja le legkésőbb ${BEALLITAS.lemondasOra} órával előtte:</p>
<p><a class="gomb kicsi" href="${vedd(lemondasLink)}">Lemondom az időpontot</a></p>
<p>Szeretettel várom:<br>${vedd(R.dorina)}<br>${vedd(R.titulus)}</p>`
    };
  },
  ertesitesDorinanak(f) {
    return {
      kinek: R.ertesitesCimzett,
      targy: `Új foglalás: ${rovidDatum(kulcsbol(f.kezd))} (${NAPOK[kulcsbol(f.kezd).getDay()]}) ${ora(f.kezd)} – ${f.nev}`,
      html: `<p>Szia Dorina!</p>
<p>Új foglalásod érkezett:</p>
<p><b>${vedd(nagy(teljesIdopont(f.kezd)))}</b></p>
<p>Vendég: <b>${vedd(f.nev)}</b><br>Telefon: <a href="tel:${vedd(f.tel.replace(/[^\d+]/g, ''))}">${vedd(f.tel)}</a><br>E-mail: ${vedd(f.email)}</p>
<p>A lapodon is ott van, a naptárfájl a levélhez csatolva.</p>`
    };
  },
  emlekezteto(f, lemondasLink) {
    return {
      kinek: f.email,
      targy: `Emlékeztető: holnap ${ora(f.kezd)} – Dor Pedi`,
      html: `<p>Kedves ${vedd(f.nev)}!</p>
<p>Emlékeztetőül: <b>holnap, ${vedd(NAPOK[kulcsbol(f.kezd).getDay()])} ${ora(f.kezd)}-kor</b> várom a rendelőben (${vedd(R.cim)}).</p>
<p>Ha mégsem tud jönni, kérem, jelezze minél előbb:</p>
<p><a class="gomb kicsi" href="${vedd(lemondasLink)}">Lemondom az időpontot</a></p>
<p>Üdvözlettel:<br>${vedd(R.dorina)}</p>`
    };
  },
  vendegLemondta(f) {
    return {
      kinek: R.ertesitesCimzett,
      targy: `Lemondás: ${rovidDatum(kulcsbol(f.kezd))} ${ora(f.kezd)} – ${f.nev}`,
      html: `<p>Szia Dorina!</p><p><b>${vedd(f.nev)}</b> lemondta ezt az időpontot: <b>${vedd(nagy(teljesIdopont(f.kezd)))}</b>.</p>
<p>Az időpont újra szabad, a vendégek ismét foglalhatják.</p>`
    };
  },
  dorinaLemondta(f) {
    return {
      kinek: f.email,
      targy: `Elmarad az időpontja – Dor Pedi, ${rovidDatum(kulcsbol(f.kezd))} ${ora(f.kezd)}`,
      html: `<p>Kedves ${vedd(f.nev)}!</p>
<p>Sajnos közbejött valami, ezért a(z) <b>${vedd(teljesIdopont(f.kezd))}</b> időpontja elmarad. Elnézést kérek!</p>
<p>Új időpontot itt foglalhat: <a href="index.html#idopontok">Dor Pedi időpontfoglalás</a></p>
<p>Üdvözlettel:<br>${vedd(R.dorina)}</p>`
    };
  }
};

function levelHTML(l, cimke) {
  return `<article class="level">
  <div class="level-fej">${cimke ? `<b>${vedd(cimke)}</b><br>` : ''}Címzett: ${vedd(l.kinek)}<br>Tárgy: <b>${vedd(l.targy)}</b></div>
  <div class="level-test">${l.html}</div>
</article>`;
}
