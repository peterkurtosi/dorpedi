/* Dor Pedi – a vendég oldala: időpont → adatok → kész; plusz lemondás a levél gombjáról. */
'use strict';

(function () {
  let valasztott = null;         // { id, kezd }
  let utolsoFoglalas = null;
  let honap = null;              // a naptárban mutatott hónap 1. napja
  let valasztottNap = null;      // 'ÉÉÉÉ-HH-NN'
  let szabadNapok = new Map();   // nap -> [{ id, kezd }]
  const HET_ROVID = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
  const HET_TELJES = ['hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat', 'vasárnap'];

  /* ---------- lépések ---------- */
  function lepes(n) {
    ['lepes1', 'lepes2', 'lepes3', 'lemondas'].forEach((id, i) => { $('#' + id).hidden = id !== (n === 'lemondas' ? 'lemondas' : 'lepes' + n); });
    $('.lepesek').hidden = n === 'lemondas';
    $$('.lepesek li').forEach(li => {
      const k = Number(li.dataset.lepes);
      li.classList.toggle('kesz', typeof n === 'number' && k < n);
      if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }
  function fokusz(id) {
    const h = $('#' + id);
    $('#idopontok').scrollIntoView({ block: 'start' });
    if (h) h.focus({ preventScroll: true });
  }

  /* ---------- 1. időpont: havi naptár + az kiválasztott nap időpontjai ---------- */
  const honapEleje = d => new Date(d.getFullYear(), d.getMonth(), 1);
  const honapot = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const elsoSzabadNapAHonapban = h => [...szabadNapok.keys()].find(k => k.slice(0, 7) === datumKulcs(h).slice(0, 7)) || null;

  async function naptarRajzol(ujraTolt = true) {
    if (ujraTolt) {
      const lista = await Adat.szabadIdopontok();
      szabadNapok = new Map();
      for (const i of lista) {
        const k = i.kezd.slice(0, 10);
        if (!szabadNapok.has(k)) szabadNapok.set(k, []);
        szabadNapok.get(k).push(i);
      }
      // elsőre (vagy ha a választott nap közben betelt) a legközelebbi szabad nap legyen kiválasztva
      if (!valasztottNap || !szabadNapok.has(valasztottNap)) {
        valasztottNap = (honap && elsoSzabadNapAHonapban(honap)) || [...szabadNapok.keys()][0] || null;
        honap = honapEleje(valasztottNap ? kulcsbol(valasztottNap) : most());
      }
    }
    const ma = most(), maK = datumKulcs(ma);
    const elsoHonap = honapEleje(ma);
    const utolsoKulcs = szabadNapok.size ? [...szabadNapok.keys()].pop() : maK;
    const utolsoHonap = honapEleje(kulcsbol(utolsoKulcs));
    if (!honap || honap < elsoHonap) honap = elsoHonap;
    if (honap > utolsoHonap) honap = utolsoHonap < elsoHonap ? elsoHonap : utolsoHonap;

    const ev = honap.getFullYear(), ho = honap.getMonth();
    const napokSzama = new Date(ev, ho + 1, 0).getDate();
    const eltolas = (new Date(ev, ho, 1).getDay() + 6) % 7;
    let cellak = '';
    for (let i = 0; i < eltolas; i++) cellak += '<span class="nap-cella ures-cella" aria-hidden="true"></span>';
    for (let n = 1; n <= napokSzama; n++) {
      const d = new Date(ev, ho, n), k = datumKulcs(d);
      const db = szabadNapok.has(k) ? szabadNapok.get(k).length : 0;
      const maJel = k === maK ? '<small>ma</small>' : '';
      const leiras = `${HONAPOK[ho]} ${n}., ${NAPOK[d.getDay()]}`;
      cellak += db
        ? `<button type="button" class="nap-cella van" data-nap="${k}" aria-pressed="${k === valasztottNap}" aria-label="${vedd(leiras)}: ${db} szabad időpont">${n}${maJel}<span class="db" aria-hidden="true">${db}</span></button>`
        : `<span class="nap-cella"><span aria-hidden="true">${n}${maJel}</span><span class="kepernyoolvaso">${vedd(leiras)}: nincs szabad időpont</span></span>`;
    }

    let panel;
    if (!szabadNapok.size) {
      panel = `<div class="ures"><b>Jelenleg nincs szabad időpont.</b><br>Dorina hamarosan újakat nyit${R.telefon ? `, vagy hívja: <a href="tel:${vedd(R.telefon.replace(/[^\d+]/g, ''))}">${vedd(R.telefon)}</a>` : ''}.</div>`;
    } else if (!valasztottNap || valasztottNap.slice(0, 7) !== datumKulcs(honap).slice(0, 7)) {
      panel = `<div class="ures">Ebben a hónapban nincs szabad időpont. Lapozzon a nyilakkal.</div>`;
    } else {
      const d = kulcsbol(valasztottNap), rel = relativNap(d);
      panel = `<h3 id="panel-cim" tabindex="-1">${vedd(napNeve(d))}${rel ? ` <span class="cimke">${rel}</span>` : ''}</h3>
  <p class="panel-sugo">Szabad időpontok – koppintson arra, amelyik jó Önnek:</p>
  <div class="orak">${szabadNapok.get(valasztottNap).map(i => `<button type="button" class="ora" data-id="${vedd(i.id)}" data-kezd="${vedd(i.kezd)}" aria-label="${vedd(napNeve(d) + ' ' + ora(i.kezd))}">${ora(i.kezd)}</button>`).join('')}</div>`;
    }

    $('#napok').innerHTML = `<div class="naptar-racs">
  <div class="naptar">
    <div class="naptar-fej">
      <button type="button" data-honap="-1" aria-label="Előző hónap"${honap <= elsoHonap ? ' disabled' : ''}>◀</button>
      <h3 aria-live="polite">${ev}. ${HONAPOK[ho]}</h3>
      <button type="button" data-honap="1" aria-label="Következő hónap"${honap >= utolsoHonap ? ' disabled' : ''}>▶</button>
    </div>
    <div class="het-napjai" aria-hidden="true">${HET_ROVID.map((r, i) => `<span title="${HET_TELJES[i]}">${r}</span>`).join('')}</div>
    <div class="naptar-napok">${cellak}</div>
    <p class="jelmagyarazat"><span><i class="j-van"></i>van szabad időpont</span><span><i class="j-nincs"></i>nincs</span><span><b class="j-db">3</b> a kis szám: hány szabad időpont van aznap</span></p>
  </div>
  <div class="idopont-panel" id="idopont-panel" aria-live="polite">${panel}</div>
</div>`;
    $('#napok').dataset.kesz = '1';   // a vészfék (index.html) ebből tudja, hogy rendben betöltött
  }

  $('#napok').addEventListener('click', async e => {
    const nap = e.target.closest('[data-nap]');
    if (nap) {
      valasztottNap = nap.dataset.nap;
      await naptarRajzol(false);
      // telefonon a panel a naptár alatt van: odagörgetünk, hogy lássa az időpontokat
      const p = $('#idopont-panel');
      p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const c = $('#panel-cim'); if (c) c.focus({ preventScroll: true });
      return;
    }
    const lap = e.target.closest('[data-honap]');
    if (lap && !lap.disabled) {
      honap = honapot(honap, Number(lap.dataset.honap));
      valasztottNap = elsoSzabadNapAHonapban(honap) || valasztottNap;
      await naptarRajzol(false);
      const ujLap = $(`[data-honap="${lap.dataset.honap}"]`);
      (ujLap && !ujLap.disabled ? ujLap : $('.naptar-fej h3')).focus?.();
      return;
    }
    const b = e.target.closest('.ora');
    if (!b) return;
    valasztott = { id: b.dataset.id, kezd: b.dataset.kezd };
    $('#valasztott-ido').textContent = `${napNeve(kulcsbol(valasztott.kezd))} ${ora(valasztott.kezd)}–${vegIdo(valasztott.kezd)}`;
    lepes(2); fokusz('lepes2-cim');
  });
  $('#masik').addEventListener('click', () => { lepes(1); naptarRajzol(); fokusz('lepes1-cim'); });

  /* ---------- 2. adatok ---------- */
  function mezoHiba(id, hibas) { $('#m-' + id).classList.toggle('hibas', hibas); $('#' + id).setAttribute('aria-invalid', String(hibas)); return hibas; }

  function emailJavaslatMutat() {
    const j = emailJavaslat($('#email').value);
    const p = $('#email-javaslat');
    if (!j) { p.hidden = true; return; }
    p.innerHTML = `Nem erre gondolt: <b>${vedd(j)}</b>? <button type="button" class="link-gomb" id="javaslat-elfogad">Igen, javítom</button>`;
    p.hidden = false;
    $('#javaslat-elfogad').addEventListener('click', () => { $('#email').value = j; p.hidden = true; mezoHiba('email', false); $('#email').focus(); });
  }
  $('#email').addEventListener('blur', emailJavaslatMutat);
  ['nev', 'tel', 'email'].forEach(id => $('#' + id).addEventListener('input', () => { if ($('#m-' + id).classList.contains('hibas')) ellenoriz(false); }));
  $('#hozzajarul').addEventListener('change', () => mezoHiba('hozzajarul', false));

  function ellenoriz(fokuszal = true) {
    const hibak = [
      mezoHiba('nev', $('#nev').value.trim().length < 3) && 'nev',
      mezoHiba('tel', !telefonJo($('#tel').value)) && 'tel',
      mezoHiba('email', !emailJo($('#email').value)) && 'email',
      mezoHiba('hozzajarul', !$('#hozzajarul').checked) && 'hozzajarul'
    ].filter(Boolean);
    if (hibak.length && fokuszal) $('#' + hibak[0]).focus();
    return hibak.length === 0;
  }

  $('#lepes2').addEventListener('submit', async e => {
    e.preventDefault();
    if (!ellenoriz()) return;
    if ($('#weboldal').value) return;              // robot töltötte ki a rejtett mezőt
    const gomb = $('#foglal-gomb');
    gomb.disabled = true; gomb.textContent = 'Foglalás folyamatban…';
    try {
      const v = await Adat.foglal(valasztott.id, { nev: $('#nev').value, tel: $('#tel').value, email: $('#email').value });
      if (!v.ok) {
        const szoveg = v.ok_kod === 'foglalt' ? 'Ezt az időpontot közben valaki más lefoglalta. Kérjük, válasszon másikat.'
          : v.ok_kod === 'kesoi' ? 'Erre az időpontra online már nem lehet foglalni. Kérjük, válasszon másikat.'
            : 'Ez az időpont már nem elérhető. Kérjük, válasszon másikat.';
        lepes(1); await naptarRajzol(); fokusz('lepes1-cim');
        uzenet(szoveg);
        return;
      }
      utolsoFoglalas = v.foglalas;
      $('#kesz-ido').textContent = nagy(teljesIdopont(v.foglalas.kezd));
      $('#kesz-email').textContent = v.foglalas.email;
      $('#levelek-tartalom').innerHTML =
        levelHTML(v.levelek.vendeg, 'A vendég kapja – azonnal') +
        levelHTML(v.levelek.dorina, 'Dorina kapja – azonnal') +
        levelHTML(v.levelek.emlekezteto, `A vendég kapja – ${BEALLITAS.lemondasOra} órával előtte`);
      lepes(3); fokusz('lepes3-cim');
    } finally {
      gomb.disabled = false; gomb.textContent = 'Lefoglalom az időpontot';
    }
  });

  /* ---------- 3. kész ---------- */
  $('#naptarba').addEventListener('click', () => utolsoFoglalas && icsLetolt(utolsoFoglalas.kezd));
  $('#uj-foglalas').addEventListener('click', () => {
    $('#lepes2').reset(); ['nev', 'tel', 'email', 'hozzajarul'].forEach(id => mezoHiba(id, false));
    $('#email-javaslat').hidden = true;
    lepes(1); naptarRajzol(); fokusz('lepes1-cim');
  });

  /* ---------- lemondás a levél gombjáról: #lemondas=KÓD ---------- */
  async function lemondasMutat(kod) {
    lepes('lemondas');
    const t = $('#lemondas-tartalom');
    const f = await Adat.foglalasKodra(kod);
    const vissza = `<p><button type="button" class="gomb" data-vissza>Új időpontot foglalok</button></p>`;
    if (!f) {
      t.innerHTML = `<p>Ezt a foglalást nem találjuk. Lehet, hogy már lemondták, vagy az időpont elmúlt.</p>${vissza}`;
    } else if (kulcsbol(f.kezd) - most() < BEALLITAS.lemondasOra * 3600000) {
      t.innerHTML = `<p class="nagy-ido">${vedd(nagy(teljesIdopont(f.kezd)))}</p>
<p>Ez az időpont már ${BEALLITAS.lemondasOra} órán belül van, ezért online nem mondható le. Kérjük, ${R.telefon ? `hívja Dorinát: <a href="tel:${vedd(R.telefon.replace(/[^\d+]/g, ''))}">${vedd(R.telefon)}</a>` : 'hívja fel Dorinát telefonon'}.</p>${vissza}`;
    } else {
      t.innerHTML = `<p>Kedves ${vedd(f.nev)}! Biztosan lemondja ezt az időpontot?</p>
<p class="nagy-ido">${vedd(nagy(teljesIdopont(f.kezd)))}</p>
<div style="display:flex;gap:.8rem;flex-wrap:wrap">
  <button type="button" class="gomb veszely fo" id="lemond-igen">Igen, lemondom</button>
  <button type="button" class="gomb" data-vissza>Mégsem, megtartom</button>
</div>`;
      $('#lemond-igen').addEventListener('click', async () => {
        const v = await Adat.lemondVendeg(kod);
        t.innerHTML = v.ok
          ? `<p><b>Lemondva.</b> Köszönjük, hogy jelezte! Az időpont felszabadult, Dorina értesítést kap róla.</p>${vissza}`
          : `<p>A lemondás nem sikerült: ${v.ok_kod === 'kesoi' ? `az időpont már ${BEALLITAS.lemondasOra} órán belül van. Kérjük, hívja fel Dorinát.` : 'a foglalást nem találjuk.'}</p>${vissza}`;
        $('#lemondas-cim').focus();
      });
    }
    fokusz('lemondas-cim');
  }
  $('#lemondas').addEventListener('click', e => {
    if (!e.target.closest('[data-vissza]')) return;
    history.replaceState(null, '', location.pathname + '#idopontok');
    lepes(1); naptarRajzol(); fokusz('lepes1-cim');
  });

  function utvonal() {
    const m = location.hash.match(/^#lemondas=([0-9a-f]{8,64})$/);
    if (m) lemondasMutat(m[1]);
  }
  window.addEventListener('hashchange', utvonal);

  /* ---------- párbeszédek, szalag, indulás ---------- */
  $$('[data-nyit]').forEach(b => b.addEventListener('click', () => $('#' + b.dataset.nyit).showModal()));
  $$('dialog [data-zar]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  $('#alaphelyzet').addEventListener('click', async () => {
    await Adat.alaphelyzet();
    if (!$('#lepes1').hidden) naptarRajzol();
    uzenet('A bemutató alaphelyzetbe állt: friss minta-időpontok.');
  });
  if (Adat.valtozasFigyelo) Adat.valtozasFigyelo(() => { if (!$('#lepes1').hidden) naptarRajzol(); });

  $$('[data-perc]').forEach(e => { e.textContent = BEALLITAS.kezelesPerc; });
  $$('[data-lemondas]').forEach(e => { e.textContent = BEALLITAS.lemondasOra; });
  if (R.telefon) {
    $('#telefon').textContent = R.telefon;
    $('#telefon').href = 'tel:' + R.telefon.replace(/[^\d+]/g, '');
    $('#telefon-sor').hidden = false;
  }
  if (!Adat.bemutato) { $('#szalag').remove(); $('#levelek').remove(); }

  betuInditas();
  lepes(1);
  naptarRajzol();
  utvonal();
})();
