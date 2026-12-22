/* Dor Pedi – a vendég oldala: időpont → adatok → kész; plusz lemondás a levél gombjáról. */
'use strict';

(function () {
  const ELSO_NAPOK = 7;          // ennyi napot mutatunk elsőre (a "Későbbi időpontok" gomb a többit)
  let valasztott = null;         // { id, kezd }
  let utolsoFoglalas = null;
  let mindetMutat = false;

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

  /* ---------- 1. időpont ---------- */
  async function napokRajzol() {
    const lista = await Adat.szabadIdopontok();
    const napok = new Map();
    for (const i of lista) {
      const k = i.kezd.slice(0, 10);
      if (!napok.has(k)) napok.set(k, []);
      napok.get(k).push(i);
    }
    const doboz = $('#napok');
    if (!napok.size) {
      doboz.innerHTML = `<div class="ures"><b>Jelenleg nincs szabad időpont.</b><br>Dorina hamarosan újakat nyit${R.telefon ? `, vagy hívja: <a href="tel:${vedd(R.telefon.replace(/[^\d+]/g, ''))}">${vedd(R.telefon)}</a>` : ''}.</div>`;
      $('#tobb-sor').hidden = true;
      return;
    }
    const kulcsok = [...napok.keys()];
    const mutatott = mindetMutat ? kulcsok : kulcsok.slice(0, ELSO_NAPOK);
    doboz.innerHTML = mutatott.map(k => {
      const d = kulcsbol(k), rel = relativNap(d);
      return `<div class="nap">
  <h3>${vedd(napNeve(d))}${rel ? ` <span class="cimke">${rel}</span>` : ''}</h3>
  <div class="orak">${napok.get(k).map(i => `<button type="button" class="ora" data-id="${vedd(i.id)}" data-kezd="${vedd(i.kezd)}" aria-label="${vedd(napNeve(d) + ' ' + ora(i.kezd))}">${ora(i.kezd)}</button>`).join('')}</div>
</div>`;
    }).join('');
    $('#tobb-sor').hidden = mindetMutat || kulcsok.length <= ELSO_NAPOK;
  }

  $('#napok').addEventListener('click', e => {
    const b = e.target.closest('.ora');
    if (!b) return;
    valasztott = { id: b.dataset.id, kezd: b.dataset.kezd };
    $('#valasztott-ido').textContent = `${napNeve(kulcsbol(valasztott.kezd))} ${ora(valasztott.kezd)}–${vegIdo(valasztott.kezd)}`;
    lepes(2); fokusz('lepes2-cim');
  });
  $('#tobb').addEventListener('click', () => { mindetMutat = true; napokRajzol(); });
  $('#masik').addEventListener('click', () => { lepes(1); napokRajzol(); fokusz('lepes1-cim'); });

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
        lepes(1); await napokRajzol(); fokusz('lepes1-cim');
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
    lepes(1); napokRajzol(); fokusz('lepes1-cim');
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
    lepes(1); napokRajzol(); fokusz('lepes1-cim');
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
    mindetMutat = false;
    if (!$('#lepes1').hidden) napokRajzol();
    uzenet('A bemutató alaphelyzetbe állt: friss minta-időpontok.');
  });
  if (Adat.valtozasFigyelo) Adat.valtozasFigyelo(() => { if (!$('#lepes1').hidden) napokRajzol(); });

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
  napokRajzol();
  utvonal();
})();
