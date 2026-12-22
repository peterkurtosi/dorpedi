/* Dor Pedi – Dorina lapja: a hét napjai, időpontnyitás koppintással, foglalások, lemondás.
   Hülyebiztos: múltba és ütközőre nem lehet nyitni, foglaltat törölni nem lehet (csak lemondani,
   megerősítéssel), minden törlés visszavonható, mentés gomb nincs (minden koppintás azonnal ment). */
'use strict';

(function () {
  const ma0 = () => { const d = most(); d.setHours(0, 0, 0, 0); return d; };
  let hetfo = hetfoje(most());
  const nyitottRacsok = new Set();
  let reszletId = null;

  const percbol = hhmm => { const [h, p] = hhmm.split(':').map(Number); return h * 60 + p; };
  const hhmm = perc => `${ket(Math.floor(perc / 60))}:${ket(perc % 60)}`;
  const telLink = t => 'tel:' + String(t).replace(/[^\d+]/g, '');

  function hetCim(h) {
    const v = napot(h, 6), ev = most().getFullYear();
    const evSz = d => (d.getFullYear() !== ev ? d.getFullYear() + '. ' : '');
    // évszám után a hónap kisbetűs ("2027. január 4–10."), mondat elején nagybetűs ("Január 4–10.")
    const elso = evSz(h) ? evSz(h) + HONAPOK[h.getMonth()] : nagy(HONAPOK[h.getMonth()]);
    return h.getMonth() === v.getMonth()
      ? `${elso} ${h.getDate()}–${v.getDate()}.`
      : `${elso} ${h.getDate()}. – ${evSz(v)}${HONAPOK[v.getMonth()]} ${v.getDate()}.`;
  }

  /* ---------- rajzolás ---------- */
  async function rajzol() {
    const fokuszKezd = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.kezd : null;
    const fokuszRacs = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.nyitRacs : null;
    const hetfoK = datumKulcs(hetfo), vasK = datumKulcs(napot(hetfo, 6)), maK = datumKulcs(most());
    const [het, mai] = await Promise.all([Adat.idopontokKozott(hetfoK, vasK), Adat.idopontokKozott(maK, maK)]);
    const mostK = idoKulcs(most());

    // mai vendégek
    $('#mai-datum').textContent = `Ma: ${NAPOK[most().getDay()]}, ${HONAPOK[most().getMonth()]} ${most().getDate()}.`;
    const maiFogl = mai.filter(i => i.foglalas);
    $('#mai-lista').innerHTML = maiFogl.length ? maiFogl.map(i => `<div class="mai-sor${i.kezd < mostK ? ' elmult' : ''}">
  <span class="ido">${ora(i.kezd)}</span><span class="ki">${vedd(i.foglalas.nev)}${i.kezd < mostK ? ' <small>(elmúlt)</small>' : ''}</span>
  <a class="gomb kicsi" href="${vedd(telLink(i.foglalas.tel))}">Hívás</a>
  <button type="button" class="gomb kicsi" data-reszlet="${vedd(i.id)}">Részletek</button></div>`).join('')
      : '<p class="semmi" style="margin:0">Ma nincs foglalásod.</p>';

    // hét
    $('#het-cim').textContent = hetCim(hetfo);
    $('#elozo-het').disabled = hetfo <= hetfoje(most());
    $('#kovetkezo-het').disabled = hetfo >= napot(hetfoje(most()), 7 * 26);
    const napok = [];
    for (let n = 0; n < 7; n++) {
      const d = napot(hetfo, n), k = datumKulcs(d);
      const aznap = het.filter(i => i.kezd.slice(0, 10) === k);
      if (d < ma0()) { napok.push(`<article class="napkartya mult"><h3>${vedd(napNeve(d))} – elmúlt nap${aznap.some(i => i.foglalas) ? ` · ${aznap.filter(i => i.foglalas).length} vendég volt` : ''}</h3></article>`); continue; }
      const maNap = k === maK;
      // a mai, már elmúlt ÜRES időpont csak zavarna: nem mutatjuk (a foglalt marad, halványan)
      const lathato = aznap.filter(i => i.foglalas || i.kezd >= mostK);
      const sorok = lathato.map(i => sorHTML(i, mostK)).join('');
      const racsNyitva = nyitottRacsok.has(k);
      napok.push(`<article class="napkartya${maNap ? ' ma-nap' : ''}" aria-labelledby="nap-${k}">
  <h3 id="nap-${k}">${vedd(napNeve(d))}${maNap ? ' <span class="cimke">Ma</span>' : ''}</h3>
  ${lathato.length ? `<ul class="sorok">${sorok}</ul>` : '<p class="semmi">Erre a napra még nincs nyitott időpont.</p>'}
  ${racsNyitva ? racsHTML(k, het, mostK) : `<button type="button" class="gomb fo" data-nyit-racs="${k}">+ Időpontot nyitok</button>`}
</article>`);
    }
    $('#napok').innerHTML = napok.join('');
    $('#napok').dataset.kesz = '1';   // a vészfék (dorina.html) ebből tudja, hogy rendben betöltött

    // levelek (bemutató)
    if (Adat.levelek && $('#levelek')) {
      const levelek = await Adat.levelek();
      $('#levelek').innerHTML = levelek.length ? levelek.map(l => `<details>
  <summary><b>${vedd(l.targy)}</b><small>${vedd(l.tipus)} · ${vedd(l.kinek)} · ${vedd(rovidDatum(kulcsbol(l.mikor)))} ${ora(l.mikor)}</small></summary>
  ${levelHTML(l)}</details>`).join('') : '<p class="semmi">Még nem ment ki levél. Foglalj egyet a vendégoldalon, és itt megjelenik.</p>';
    }

    if (fokuszKezd) { const c = $(`.csip[data-kezd="${fokuszKezd}"]`); if (c) c.focus(); }
    else if (fokuszRacs) { const c = $(`[data-nyit-racs="${fokuszRacs}"]`); if (c) c.focus(); }
  }

  function sorHTML(i, mostK) {
    const elmult = i.kezd < mostK;
    if (i.foglalas) {
      return `<li class="sor foglalt${elmult ? ' elmult' : ''}"><span class="ido">${ora(i.kezd)}</span>
  <span class="ki"><span class="allapot">Foglalt</span><b>${vedd(i.foglalas.nev)}</b></span>
  <span class="gombok"><a class="gomb kicsi" href="${vedd(telLink(i.foglalas.tel))}">Hívás</a>
  <button type="button" class="gomb kicsi" data-reszlet="${vedd(i.id)}">Részletek</button></span></li>`;
    }
    return `<li class="sor szabad${elmult ? ' elmult' : ''}"><span class="ido">${ora(i.kezd)}</span>
  <span class="ki"><span class="allapot">Szabad</span>${elmult ? 'elmúlt, senki nem foglalta' : 'még senki nem foglalta'}</span>
  ${elmult ? '' : `<span class="gombok"><button type="button" class="gomb kicsi veszely" data-torol="${vedd(i.id)}" data-kezd-sor="${vedd(i.kezd)}">Törlöm</button></span>`}</li>`;
  }

  function racsHTML(k, het, mostK) {
    const L = BEALLITAS.kezelesPerc;
    const csipek = [];
    for (let p = percbol(BEALLITAS.nyitasTol); p + L <= percbol(BEALLITAS.nyitasIg); p += BEALLITAS.racsPerc) {
      const kezd = `${k}T${hhmm(p)}`;
      const t = kulcsbol(kezd).getTime();
      const sajat = het.find(i => i.kezd === kezd);
      let attr, kis = '', cimke;
      if (sajat && sajat.foglalas) { attr = 'disabled class="csip foglalt-csip"'; kis = 'foglalt'; cimke = 'foglalt'; }
      else if (kezd <= mostK) { attr = 'disabled class="csip"'; kis = 'elmúlt'; cimke = 'elmúlt'; }
      else if (sajat) { attr = `class="csip" aria-pressed="true" data-id="${vedd(sajat.id)}"`; cimke = 'nyitva, a vendégek látják'; }
      else if (het.some(i => Math.abs(kulcsbol(i.kezd).getTime() - t) < L * 60000)) { attr = 'disabled class="csip"'; kis = 'ütközik'; cimke = 'ütközik egy másik időponttal'; }
      else { attr = 'class="csip" aria-pressed="false"'; cimke = 'nincs nyitva'; }
      csipek.push(`<button type="button" ${attr} data-kezd="${kezd}" aria-label="${ora(kezd)}, ${cimke}">${ora(kezd)}${kis ? `<small>${kis}</small>` : ''}</button>`);
    }
    return `<div class="racs" role="group" aria-label="Időpontok nyitása">
  <p>Koppints az órára: a <b>pipás</b> időpontot a vendégek azonnal látják. Ha mégsem kell, koppints rá még egyszer.</p>
  <div class="csipek">${csipek.join('')}</div>
  <button type="button" class="gomb fo" data-racs-kesz="${k}">Kész</button>
</div>`;
  }

  /* ---------- műveletek ---------- */
  async function torol(id, kezd) {
    const v = await Adat.torolSzabad(id);
    if (!v.ok) { uzenet(v.ok_kod === 'foglalt' ? 'Ezt közben lefoglalták, ezért nem törölhető. Lemondani a Részletek gombbal tudod.' : 'Ez az időpont már nincs meg.'); return rajzol(); }
    await rajzol();
    uzenet(`${nagy(NAPOK[kulcsbol(kezd).getDay()])} ${ora(kezd)} törölve.`, {
      felirat: 'Visszavonom',
      tedd: async () => { const r = await Adat.nyit(kezd); await rajzol(); uzenet(r.ok ? `${ora(kezd)} újra nyitva.` : 'Már nem lehet visszanyitni (elmúlt, vagy ütközik).'); }
    });
  }

  $('#napok').addEventListener('click', async e => {
    const nyitR = e.target.closest('[data-nyit-racs]');
    if (nyitR) { nyitottRacsok.add(nyitR.dataset.nyitRacs); await rajzol(); const c = $(`#nap-${nyitR.dataset.nyitRacs}`).parentElement.querySelector('.csip:not(:disabled)'); if (c) c.focus(); return; }
    const kesz = e.target.closest('[data-racs-kesz]');
    if (kesz) { const k = kesz.dataset.racsKesz; nyitottRacsok.delete(k); await rajzol(); const b = $(`[data-nyit-racs="${k}"]`); if (b) b.focus(); return; }
    const csip = e.target.closest('.csip');
    if (csip && !csip.disabled) {
      const kezd = csip.dataset.kezd;
      if (csip.getAttribute('aria-pressed') === 'true') { await torol(csip.dataset.id, kezd); }
      else {
        const v = await Adat.nyit(kezd);
        await rajzol();
        uzenet(v.ok ? `${ora(kezd)} megnyitva – a vendégek már látják.` : v.ok_kod === 'utkozik' ? 'Ez ütközik egy másik időponttal.' : 'Ez az időpont már elmúlt.');
      }
      return;
    }
    const tor = e.target.closest('[data-torol]');
    if (tor) { await torol(tor.dataset.torol, tor.dataset.kezdSor); return; }
    const resz = e.target.closest('[data-reszlet]');
    if (resz) reszletek(resz.dataset.reszlet);
  });
  $('#mai-lista').addEventListener('click', e => { const r = e.target.closest('[data-reszlet]'); if (r) reszletek(r.dataset.reszlet); });

  /* ---------- részletek, lemondás ---------- */
  async function reszletek(id) {
    reszletId = id;
    const k = (await Adat.idopontokKozott('0000-01-01', '9999-12-31')).find(i => i.id === id);
    if (!k || !k.foglalas) { uzenet('Ez a foglalás már nincs meg.'); return rajzol(); }
    const f = k.foglalas, elmult = k.kezd < idoKulcs(most());
    $('#reszletek-tartalom').innerHTML = `<h2 id="reszletek-cim">${vedd(f.nev)}</h2>
<p class="nagy-ido">${vedd(napNeve(kulcsbol(k.kezd)))} ${ora(k.kezd)}–${vegIdo(k.kezd)}</p>
<dl class="adatsor">
  <dt>Telefon</dt><dd><a href="${vedd(telLink(f.tel))}">${vedd(f.tel)}</a></dd>
  <dt>E-mail</dt><dd><a href="mailto:${vedd(f.email)}">${vedd(f.email)}</a></dd>
  <dt>Foglalta</dt><dd>${vedd(rovidDatum(kulcsbol(f.mikor)))} ${ora(f.mikor)}</dd>
</dl>
<div class="gombsor">
  <a class="gomb fo" href="${vedd(telLink(f.tel))}">Felhívom</a>
  <button type="button" class="gomb" data-zar>Bezárom</button>
</div>
${elmult ? '' : `<p style="margin:1.4rem 0 0;padding-top:1rem;border-top:1px solid var(--vonal)"><button type="button" class="gomb veszely" data-lemond>Lemondom ezt a foglalást</button></p>`}`;
    $('#reszletek').showModal();
  }

  $('#reszletek').addEventListener('click', async e => {
    const dlg = $('#reszletek');
    if (e.target === dlg || e.target.closest('[data-zar]')) { dlg.close(); return; }
    if (e.target.closest('[data-lemond]')) {
      const k = (await Adat.idopontokKozott('0000-01-01', '9999-12-31')).find(i => i.id === reszletId);
      if (!k || !k.foglalas) { dlg.close(); return rajzol(); }
      $('#reszletek-tartalom').innerHTML = `<h2 id="reszletek-cim">Biztosan lemondod?</h2>
<p><b>${vedd(k.foglalas.nev)}</b> e-mailt kap, hogy a(z) <b>${vedd(teljesIdopont(k.kezd))}</b> időpont elmarad.</p>
<p>Az időpont lekerül a lapodról. Ha mégis ráérsz, később újra megnyithatod.</p>
<div class="gombsor">
  <button type="button" class="gomb veszely fo" data-lemond-igen>Igen, lemondom</button>
  <button type="button" class="gomb" data-zar>Mégsem</button>
</div>`;
      $('[data-zar]', dlg).focus();
      return;
    }
    if (e.target.closest('[data-lemond-igen]')) {
      const k = (await Adat.idopontokKozott('0000-01-01', '9999-12-31')).find(i => i.id === reszletId);
      const v = await Adat.lemondDorina(reszletId);
      dlg.close();
      await rajzol();
      uzenet(v.ok ? `Lemondva. ${k ? k.foglalas.nev : 'A vendég'} e-mailt kapott róla.` : 'Ez a foglalás már nincs meg.');
    }
  });

  /* ---------- hét másolása ---------- */
  $('#het-masol').addEventListener('click', async () => {
    const hetfoK = datumKulcs(hetfo), vasK = datumKulcs(napot(hetfo, 6));
    const db = (await Adat.idopontokKozott(hetfoK, vasK)).length;
    const kov = napot(hetfo, 7);
    $('#masol-tartalom').innerHTML = db ? `<h2 id="masol-cim">A jövő hét megnyitása</h2>
<p>A(z) <b>${vedd(hetCim(kov))}</b> hétre ugyanezekre az órákra nyitok időpontot: <b>${db} időpont</b>.</p>
<p>Ami ütközne, vagy már elmúlt, kimarad. A mostani foglalások nem változnak.</p>
<div class="gombsor"><button type="button" class="gomb fo" data-masol-igen>Megnyitom</button><button type="button" class="gomb" data-zar>Mégsem</button></div>`
      : `<h2 id="masol-cim">Nincs mit átmásolni</h2><p>Ezen a héten még nincs időpont. Előbb nyiss néhányat a „+ Időpontot nyitok” gombbal.</p>
<div class="gombsor"><button type="button" class="gomb fo" data-zar>Rendben</button></div>`;
    $('#masol-dlg').showModal();
  });
  $('#masol-dlg').addEventListener('click', async e => {
    const dlg = $('#masol-dlg');
    if (e.target === dlg || e.target.closest('[data-zar]')) { dlg.close(); return; }
    if (e.target.closest('[data-masol-igen]')) {
      const v = await Adat.hetetMasol(datumKulcs(hetfo));
      dlg.close();
      await rajzol();
      uzenet(`${v.uj} időpontot nyitottam a jövő hétre${v.kimaradt ? `, ${v.kimaradt} kimaradt (ütközött vagy elmúlt)` : ''}.`, {
        felirat: 'Megnézem', tedd: () => { hetfo = napot(hetfo, 7); rajzol().then(() => $('#het-cim').focus()); }
      });
    }
  });

  /* ---------- hétváltó, szalag, indulás ---------- */
  $('#elozo-het').addEventListener('click', () => { hetfo = napot(hetfo, -7); rajzol(); });
  $('#kovetkezo-het').addEventListener('click', () => { hetfo = napot(hetfo, 7); rajzol(); });
  $('#alaphelyzet').addEventListener('click', async () => {
    await Adat.alaphelyzet(); nyitottRacsok.clear(); hetfo = hetfoje(most());
    await rajzol(); uzenet('A bemutató alaphelyzetbe állt: friss minta-időpontok.');
  });
  if (Adat.valtozasFigyelo) Adat.valtozasFigyelo(rajzol);
  if (!Adat.bemutato) { $('#szalag').remove(); $('#levelnaplo').remove(); }

  betuInditas();
  rajzol();
})();
