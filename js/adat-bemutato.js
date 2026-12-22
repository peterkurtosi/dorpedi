/* Dor Pedi – BEMUTATÓ adatréteg: minden a böngésző localStorage-ában, levél nem megy ki.
   Az éles változat ugyanezt a felületet (window.Adat) adja, de a Google Apps Script háttérrel beszél.
   Minden függvény Promise-t ad vissza, hogy a két változat felcserélhető legyen. */
'use strict';

(function () {
  const KULCS = 'dorpedi-bemutato-v1';
  const L = BEALLITAS.kezelesPerc;

  const ujId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ujKod = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

  function mintaAdat() {
    // a mai naptól 3 hétre, hétköznap-mintával; néhány kitalált foglalás (example.com címek)
    const minta = {
      1: ['14:00', '15:00', '16:00', '17:00'],                 // hétfő
      2: ['08:00', '09:00', '10:00', '11:00', '16:00'],        // kedd
      3: [],                                                    // szerda: Medical Center
      4: ['14:00', '15:00', '16:00', '17:00', '18:00'],        // csütörtök
      5: ['08:00', '09:00', '10:00', '11:00'],                 // péntek
      6: ['09:00', '10:00', '11:00'],                          // szombat
      0: []                                                     // vasárnap
    };
    const vendegek = [
      { nev: 'Minta Mária', tel: '06 30 000 0001', email: 'minta.maria@example.com' },
      { nev: 'Próba Pál', tel: '06 20 000 0002', email: 'proba.pal@example.com' },
      { nev: 'Teszt Teréz', tel: '06 70 000 0003', email: 'teszt.terez@example.com' },
      { nev: 'Példa Piroska', tel: '06 30 000 0004', email: 'pelda.piroska@example.com' },
      { nev: 'Kitalált Károly', tel: '06 20 000 0005', email: 'kitalalt.karoly@example.com' }
    ];
    const ma = most(); ma.setHours(0, 0, 0, 0);
    const idopontok = [];
    let v = 0;
    for (let n = 0; n < 21; n++) {
      const d = napot(ma, n);
      (minta[d.getDay()] || []).forEach((t, i) => {
        const kezd = `${datumKulcs(d)}T${t}`;
        // az első két hétben minden harmadik időpont foglalt
        const foglalt = n < 14 && (i + n) % 3 === 0;
        idopontok.push({
          id: ujId(), kezd,
          foglalas: foglalt ? { ...vendegek[v++ % vendegek.length], mikor: idoKulcs(most()), kod: ujKod() } : null
        });
      });
    }
    return { v: 1, letrehozva: idoKulcs(most()), idopontok, levelek: [] };
  }

  function olvas() {
    try {
      const a = JSON.parse(localStorage.getItem(KULCS));
      if (a && a.v === 1 && Array.isArray(a.idopontok)) return a;
    } catch (e) { /* sérült: újrakezdjük */ }
    const a = mintaAdat(); ir(a); return a;
  }
  function ir(a) {
    a.idopontok.sort((x, y) => x.kezd.localeCompare(y.kezd));
    localStorage.setItem(KULCS, JSON.stringify(a));
  }
  const kesz = x => Promise.resolve(JSON.parse(JSON.stringify(x)));
  const mostK = () => idoKulcs(most());   // budapesti most, 'ÉÉÉÉ-HH-NNTÓÓ:PP'
  function utkozik(a, kezd, kiveveId) {
    const t = kulcsbol(kezd).getTime();
    return a.idopontok.some(i => i.id !== kiveveId && Math.abs(kulcsbol(i.kezd).getTime() - t) < L * 60000);
  }
  function levelNaplo(a, l, tipus) {
    a.levelek.unshift({ mikor: mostK(), tipus, kinek: l.kinek, targy: l.targy, html: l.html });
    a.levelek = a.levelek.slice(0, 30);
  }
  const lemondasLink = kod => `index.html#lemondas=${kod}`;

  window.Adat = {
    bemutato: true,

    /* ---- vendég ---- */
    szabadIdopontok() {
      const a = olvas();
      const tol = idoKulcs(percet(most(), BEALLITAS.minElotte));
      const ig = idoKulcs(napot(most(), BEALLITAS.napokElore));
      return kesz(a.idopontok.filter(i => !i.foglalas && i.kezd >= tol && i.kezd <= ig).map(i => ({ id: i.id, kezd: i.kezd })));
    },

    foglal(id, vendeg) {
      const a = olvas();
      const i = a.idopontok.find(x => x.id === id);
      if (!i) return kesz({ ok: false, ok_kod: 'nincs' });
      if (i.foglalas) return kesz({ ok: false, ok_kod: 'foglalt' });
      if (i.kezd < idoKulcs(percet(most(), BEALLITAS.minElotte))) return kesz({ ok: false, ok_kod: 'kesoi' });
      i.foglalas = { nev: vendeg.nev.trim(), tel: vendeg.tel.trim(), email: vendeg.email.trim(), mikor: mostK(), kod: ujKod() };
      const f = { kezd: i.kezd, ...i.foglalas };
      const l1 = LEVEL.visszaigazolas(f, lemondasLink(f.kod));
      const l2 = LEVEL.ertesitesDorinanak(f);
      const l3 = LEVEL.emlekezteto(f, lemondasLink(f.kod));
      levelNaplo(a, l2, 'Értesítés Dorinának');
      levelNaplo(a, l1, 'Visszaigazolás a vendégnek');
      ir(a);
      return kesz({ ok: true, foglalas: f, levelek: { vendeg: l1, dorina: l2, emlekezteto: l3 } });
    },

    foglalasKodra(kod) {
      const i = olvas().idopontok.find(x => x.foglalas && x.foglalas.kod === kod);
      return kesz(i ? { kezd: i.kezd, nev: i.foglalas.nev } : null);
    },

    lemondVendeg(kod) {
      const a = olvas();
      const i = a.idopontok.find(x => x.foglalas && x.foglalas.kod === kod);
      if (!i) return kesz({ ok: false, ok_kod: 'nincs' });
      if (kulcsbol(i.kezd) - most() < BEALLITAS.lemondasOra * 3600000) return kesz({ ok: false, ok_kod: 'kesoi' });
      const f = { kezd: i.kezd, ...i.foglalas };
      i.foglalas = null;               // az időpont újra szabad
      levelNaplo(a, LEVEL.vendegLemondta(f), 'Lemondás – értesítés Dorinának');
      ir(a);
      return kesz({ ok: true });
    },

    /* ---- Dorina ---- */
    idopontokKozott(tolNap, igNap) {      // 'ÉÉÉÉ-HH-NN', mindkettő benne
      const a = olvas();
      return kesz(a.idopontok.filter(i => i.kezd.slice(0, 10) >= tolNap && i.kezd.slice(0, 10) <= igNap));
    },

    nyit(kezd) {
      const a = olvas();
      if (kezd <= mostK()) return kesz({ ok: false, ok_kod: 'mult' });
      if (utkozik(a, kezd)) return kesz({ ok: false, ok_kod: 'utkozik' });
      const i = { id: ujId(), kezd, foglalas: null };
      a.idopontok.push(i); ir(a);
      return kesz({ ok: true, idopont: i });
    },

    torolSzabad(id) {
      const a = olvas();
      const i = a.idopontok.find(x => x.id === id);
      if (!i) return kesz({ ok: false, ok_kod: 'nincs' });
      if (i.foglalas) return kesz({ ok: false, ok_kod: 'foglalt' });   // foglaltat csak lemondással
      a.idopontok = a.idopontok.filter(x => x.id !== id); ir(a);
      return kesz({ ok: true, idopont: i });
    },

    lemondDorina(id) {
      const a = olvas();
      const i = a.idopontok.find(x => x.id === id);
      if (!i || !i.foglalas) return kesz({ ok: false, ok_kod: 'nincs' });
      const f = { kezd: i.kezd, ...i.foglalas };
      a.idopontok = a.idopontok.filter(x => x.id !== id);   // Dorina azért mond le, mert nem ér rá
      levelNaplo(a, LEVEL.dorinaLemondta(f), 'Lemondás – levél a vendégnek');
      ir(a);
      return kesz({ ok: true });
    },

    /** A hét (hétfő 'ÉÉÉÉ-HH-NN') összes időpontja a következő hétre, szabadként; ami ütközne vagy múlt, kimarad. */
    hetetMasol(hetfoKulcs) {
      const a = olvas();
      const h = kulcsbol(hetfoKulcs), vasarnap = datumKulcs(napot(h, 6));
      const forras = a.idopontok.filter(i => i.kezd.slice(0, 10) >= hetfoKulcs && i.kezd.slice(0, 10) <= vasarnap);
      let uj = 0, kimaradt = 0;
      for (const i of forras) {
        const kezd = idoKulcs(napot(kulcsbol(i.kezd), 7));
        if (kezd <= mostK() || utkozik(a, kezd)) { kimaradt++; continue; }
        a.idopontok.push({ id: ujId(), kezd, foglalas: null }); uj++;
      }
      ir(a);
      return kesz({ ok: true, uj, kimaradt });
    },

    levelek() { return kesz(olvas().levelek); },

    /* ---- csak bemutató ---- */
    alaphelyzet() { const a = mintaAdat(); ir(a); return kesz({ ok: true }); },
    valtozasFigyelo(fn) { window.addEventListener('storage', e => { if (e.key === KULCS) fn(); }); }
  };
})();
