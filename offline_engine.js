// ŞEF — Cihaz İçi Tam Çevrimdışı (Offline-First) Motor
// İnternet veya PC sunucusu yokken (Android PWA / uçak modu) tüm API'leri
// localStorage + window.SEF_DATA üzerinde birebir çalıştırır.
(function () {
  const DB_KEY = 'sef_offline_db_v1';
  const SESS_KEY = 'sef_offline_uid_v1';
  const RL_KEY = 'sef_offline_rl_v1';
  const MAX_ATTEMPTS = 5;
  const LOCK_MS = 5 * 60 * 1000;

  const D = () => window.SEF_DATA;
  const isoToday = () => new Date().toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = new Date(iso); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const rnd = (v, p = 1) => Math.round(v * 10 ** p) / 10 ** p;

  // ------------------------------------------------------------------ STORAGE & SEED
  let _memDB = null;
  function loadDB() {
    if (_memDB) return _memDB;
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) { _memDB = JSON.parse(raw); return _memDB; }
    } catch (_) {}
    _memDB = seedDB();
    saveDB(_memDB);
    return _memDB;
  }
  function saveDB(db) {
    _memDB = db;
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (_) {}
  }
  function nextId(arr) {
    return arr.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0) + 1;
  }

  function seedDB() {
    const t = isoToday();
    return {
      settings: { aile_adi: 'Balıkesir Çekirdek Aile Mutfağı', sehir: 'Balıkesir', aylik_butce: 22000 },
      users: [
        { id: 1, ad: 'Ayşe (Anne)', avatar: '👩‍🍳', renk: '#c85a32', pin: '1234', roller: ['yonetici', 'pisiren', 'davet', 'yiyen'], giris_yapar: 1, aktif: 1,
          profil: { yas: 42, cinsiyet: 'K', kilo: 68, boy: 164, aktivite: 'orta', hedef: 'ver', diyet: 'hepsi', alerjiler: [], saglik: ['insulin_direnci', 'anemi'], sevmedikleri: ['kereviz'], not: 'Akşamları hafif, demir ve lif ağırlıklı beslenmek istiyor.' } },
        { id: 2, ad: 'Mehmet (Baba)', avatar: '🛒', renk: '#2b6cb0', pin: '1234', roller: ['yonetici', 'temin', 'davet', 'yiyen'], giris_yapar: 1, aktif: 1,
          profil: { yas: 45, cinsiyet: 'E', kilo: 86, boy: 178, aktivite: 'az', hedef: 'ver', diyet: 'hepsi', alerjiler: [], saglik: ['hipertansiyon', 'kolesterol'], sevmedikleri: ['bamya'], not: 'Tuzu azaltılmış, zeytinyağlı ve balık ağırlıklı yemekler tercih ediyor.' } },
        { id: 3, ad: 'Zeynep (16)', avatar: '🥗', renk: '#2f855a', pin: '1234', roller: ['pisiren', 'yiyen'], giris_yapar: 1, aktif: 1,
          profil: { yas: 16, cinsiyet: 'K', kilo: 54, boy: 165, aktivite: 'orta', hedef: 'koru', diyet: 'hepsi', alerjiler: [], saglik: [], sevmedikleri: ['pirasa', 'dana_ciger'], not: 'Lise öğrencisi; okul beslenmesi ve pratik ara öğünler önemli.' } },
        { id: 4, ad: 'Efe (11)', avatar: '⚽', renk: '#d69e2e', pin: '1234', roller: ['yiyen'], giris_yapar: 1, aktif: 1,
          profil: { yas: 11, cinsiyet: 'E', kilo: 39, boy: 146, aktivite: 'yuksek', hedef: 'koru', diyet: 'hepsi', alerjiler: [], saglik: [], sevmedikleri: ['kabak', 'enginar'], not: 'Futbol antrenmanı yapıyor, yüksek enerji ve kalsiyum/protein önemli.' } },
        { id: 5, ad: 'Elif (6)', avatar: '🍓', renk: '#b83280', pin: '1234', roller: ['yiyen'], giris_yapar: 0, aktif: 1,
          profil: { yas: 6, cinsiyet: 'K', kilo: 21, boy: 116, aktivite: 'orta', hedef: 'koru', diyet: 'hepsi', alerjiler: ['yerfistigi'], saglik: [], sevmedikleri: ['aci_biber', 'pul_biber'], not: 'Acı yemiyor; yer fıstığı alerjisi var!' } },
      ],
      guests: [
        { id: 1, ad: 'Fatma Teyze (Anneanne)', yakinlik: 'Akraba', profil: { yas: 69, cinsiyet: 'K', kilo: 70, boy: 158, aktivite: 'az', diyet: 'hepsi', alerjiler: [], saglik: ['diyabet', 'hipertansiyon'], sevmedikleri: [], not: 'Az şekerli ve tuzsuz yemek ister.' } },
        { id: 2, ad: 'Ahmet Amca (Dede)', yakinlik: 'Akraba', profil: { yas: 72, cinsiyet: 'E', kilo: 78, boy: 170, aktivite: 'az', diyet: 'hepsi', alerjiler: [], saglik: ['gut', 'kalp'], sevmedikleri: [], not: 'Zeytinyağlıları çok sever.' } },
        { id: 3, ad: 'Selin (Komşu)', yakinlik: 'Komşu', profil: { yas: 36, cinsiyet: 'K', kilo: 60, boy: 166, aktivite: 'orta', diyet: 'vejetaryen', alerjiler: [], saglik: ['laktoz'], sevmedikleri: [], not: 'Et/balık yemiyor.' } },
        { id: 4, ad: 'Kerem (İş Arkadaşı)', yakinlik: 'Arkadaş', profil: { yas: 41, cinsiyet: 'E', kilo: 80, boy: 176, aktivite: 'orta', diyet: 'hepsi', alerjiler: ['gluten'], saglik: ['colyak'], sevmedikleri: [], not: 'Çölyak hastası — kesinlikle gluten içermemeli!' } },
      ],
      custom_recipes: [],
      ratings: [],
      favorites: [],
      plan_items: [],
      events: [],
      event_guests: [],
      event_items: [],
      event_tasks: [],
      stock: [
        { id: 1, malzeme_key: 'zeytinyagi', ad: 'Zeytinyağı (Edremit natürel sızma)', miktar_g: 3000, konum: 'Kiler', skt: addDays(t, 240), notu: 'Tenekeden' },
        { id: 2, malzeme_key: 'tereyagi', ad: 'Tereyağı', miktar_g: 400, konum: 'Buzdolabı', skt: addDays(t, 20), notu: 'Balıkesir köy' },
        { id: 3, malzeme_key: 'un', ad: 'Buğday unu', miktar_g: 2000, konum: 'Kiler', skt: addDays(t, 150), notu: '' },
        { id: 4, malzeme_key: 'pirinc', ad: 'Pirinç (Gönen baldo)', miktar_g: 1500, konum: 'Kiler', skt: addDays(t, 200), notu: '' },
        { id: 5, malzeme_key: 'bulgur', ad: 'Pilavlık bulgur', miktar_g: 1000, konum: 'Kiler', skt: addDays(t, 200), notu: '' },
        { id: 6, malzeme_key: 'kirmizi_mercimek', ad: 'Kırmızı mercimek', miktar_g: 1000, konum: 'Kiler', skt: addDays(t, 200), notu: '' },
        { id: 7, malzeme_key: 'sogan', ad: 'Kuru soğan', miktar_g: 1800, konum: 'Kiler', skt: addDays(t, 21), notu: '' },
        { id: 8, malzeme_key: 'patates', ad: 'Patates', miktar_g: 2500, konum: 'Kiler', skt: addDays(t, 21), notu: '' },
        { id: 9, malzeme_key: 'domates', ad: 'Domates', miktar_g: 900, konum: 'Buzdolabı', skt: addDays(t, 4), notu: 'Önce tüket' },
        { id: 10, malzeme_key: 'ispanak', ad: 'Ispanak', miktar_g: 750, konum: 'Buzdolabı', skt: addDays(t, 2), notu: 'SKT yakın!' },
        { id: 11, malzeme_key: 'tavuk_gogus', ad: 'Tavuk göğsü', miktar_g: 700, konum: 'Buzdolabı', skt: addDays(t, 2), notu: 'Yarın pişir' },
        { id: 12, malzeme_key: 'yumurta', ad: 'Yumurta', miktar_g: 660, konum: 'Buzdolabı', skt: addDays(t, 14), notu: '12 adet' },
        { id: 13, malzeme_key: 'sut', ad: 'Süt', miktar_g: 2000, konum: 'Buzdolabı', skt: addDays(t, 4), notu: '' },
        { id: 14, malzeme_key: 'yogurt', ad: 'Yoğurt', miktar_g: 1500, konum: 'Buzdolabı', skt: addDays(t, 6), notu: '' },
        { id: 15, malzeme_key: 'beyaz_peynir', ad: 'Beyaz peynir', miktar_g: 600, konum: 'Buzdolabı', skt: addDays(t, 15), notu: '' },
        { id: 16, malzeme_key: 'domates_salcasi', ad: 'Domates salçası', miktar_g: 700, konum: 'Buzdolabı', skt: addDays(t, 90), notu: '' },
        { id: 17, malzeme_key: 'limon', ad: 'Limon', miktar_g: 600, konum: 'Buzdolabı', skt: addDays(t, 12), notu: '' },
        { id: 18, malzeme_key: 'tuz', ad: 'Tuz', miktar_g: 750, konum: 'Kiler', skt: addDays(t, 365), notu: '' },
      ],
      stock_min: { zeytinyagi: 750, un: 500, pirinc: 500, sogan: 500, patates: 800, yumurta: 330, sut: 1000, yogurt: 500 },
      shopping: [],
      expenses: [
        { id: 1, tarih: addDays(t, -4), tutar: 1450, kategori: 'pazar', aciklama: 'Balıkesir Cumartesi pazarı', user_id: 2 },
        { id: 2, tarih: addDays(t, -2), tutar: 1850, kategori: 'kasap', aciklama: 'Dana kıyma ve tavuk', user_id: 2 },
      ],
      prices: {},
      food_log: [],
      weight_log: [],
    };
  }

  // ------------------------------------------------------------------ NUTRITION & PLANNER PORT
  function liveIngMap(db) {
    const m = {};
    for (const ing of D().ingredients) {
      m[ing.key] = db.prices[ing.key] !== undefined ? { ...ing, fiyat_kg: Number(db.prices[ing.key]) } : ing;
    }
    return m;
  }
  function allRecipes(db) { return [...D().recipes, ...(db.custom_recipes || []).map(r => ({ ...r, ozel: true }))]; }
  function recipeMap(db) { const m = {}; allRecipes(db).forEach(r => m[r.id] = r); return m; }
  function stockMap(db) {
    const m = {};
    for (const s of db.stock) if (s.miktar_g > 0 && s.malzeme_key) m[s.malzeme_key] = (m[s.malzeme_key] || 0) + Number(s.miktar_g);
    return m;
  }

  function formatAmount(g, ing) {
    const b = ing.birim, bg = ing.birim_gram || 1;
    if ((b === 'adet' || b === 'demet' || b === 'dis') && bg > 1) {
      const n = g / bg;
      if (n < 0.3) return `${Math.round(g)} g`;
      const q = Math.round(n * 2) / 2;
      const lbl = { adet: 'adet', demet: 'demet', dis: 'diş' }[b];
      return `${String(q).replace('.5', ',5')} ${lbl} (~${Math.round(g)} g)`;
    }
    if (b === 'ml') return g >= 1000 ? `${rnd(g / 1000, 2)} L` : `${Math.round(g)} ml`;
    return g >= 1000 ? `${rnd(g / 1000, 2)} kg` : `${Math.round(g)} g`;
  }

  function computeRecipe(recipe, ingMap, servings = null, tuzCarp = 1.0) {
    const base = recipe.porsiyon || 5;
    const scale = servings ? servings / base : 1.0;
    const nuts = D().nutrients, meths = D().methods, Y = D().yields, FL = D().fat_loss;
    const raw = {}, cooked = {};
    nuts.forEach(n => { raw[n] = 0; cooked[n] = 0; });
    let rawW = 0, cookedW = 0, cost = 0;
    const lines = [];
    const hasWater = recipe.malzemeler.some(l => l[0] === 'su');
    for (const line of recipe.malzemeler) {
      const key = line[0], g = Number(line[1]) * scale, opts = line[2] || {};
      const ing = ingMap[key];
      if (!ing) continue;
      const m = opts.yontem || recipe.yontem;
      const meth = meths[m] || meths.cig;
      const grp = ing.grup;
      let eaten = g;
      if (opts.emilim !== undefined) eaten = g * Number(opts.emilim);
      if (key === 'tuz') eaten = g * tuzCarp;
      const fatF = ['et', 'tavuk', 'balik'].includes(grp) ? (FL[m] || 1.0) : 1.0;
      for (const n of nuts) {
        const v = (ing.besin[n] || 0) * eaten / 100.0;
        raw[n] += v;
        let cv = v * (meth.tutulum[n] ?? 1.0);
        if (n === 'yag' || n === 'doymus') cv = v * fatF;
        cooked[n] += cv;
      }
      if (fatF < 1.0) cooked.kcal -= (ing.besin.yag || 0) * eaten / 100.0 * (1 - fatF) * 9;
      if (grp !== 'su') rawW += g;
      let yf = m === 'cig' ? 1.0 : ((Y[grp] && Y[grp][m] !== undefined) ? Y[grp][m] : 1.0);
      if (hasWater && (grp === 'baklagil' || grp === 'tahil') && ['corba', 'tencere', 'duduklu', 'firin', 'sote'].includes(m)) yf = 1.0;
      cookedW += opts.emilim !== undefined ? eaten : g * yf;
      const lcost = ing.fiyat_kg * g / 1000.0;
      cost += lcost;
      lines.push({ key, ad: ing.ad, gram: rnd(g, 1), yontem: m, birim: ing.birim, miktar_metin: formatAmount(g, ing), not: opts.not || '', maliyet: rnd(lcost, 2), reyon: ing.reyon });
    }
    const nServ = servings || base;
    const per = {}, perRaw = {}, deg = {};
    for (const n of nuts) {
      per[n] = rnd(cooked[n] / nServ, 2);
      perRaw[n] = rnd(raw[n] / nServ, 2);
      if (raw[n] > 0.0001) deg[n] = rnd((cooked[n] - raw[n]) / raw[n] * 100, 1);
    }
    return { porsiyon: nServ, porsiyon_besin: per, porsiyon_besin_cig: perRaw, degisim_yuzde: deg, cig_agirlik: Math.round(rawW), pismis_agirlik: Math.round(cookedW), porsiyon_gram: Math.round(cookedW / nServ), maliyet: rnd(cost, 2), porsiyon_maliyet: rnd(cost / nServ, 2), malzemeler: lines };
  }

  function recipeProfile(recipe, ingMap) {
    const al = new Set(), fl = new Set();
    let hasHoney = false;
    for (const l of recipe.malzemeler) {
      const ing = ingMap[l[0]];
      if (!ing) continue;
      (ing.alerjenler || []).forEach(a => al.add(a));
      (ing.bayraklar || []).forEach(b => fl.add(b));
      if (ing.key === 'bal') hasHoney = true;
    }
    return {
      alerjenler: [...al].sort(), bayraklar: [...fl].sort(),
      vegan: !fl.has('hayvansal') && !hasHoney,
      vejetaryen: !fl.has('et') && !fl.has('balik'),
      pesketaryen: !fl.has('et'),
      glutensiz: !al.has('gluten'), laktozsuz: !al.has('sut'),
    };
  }

  function fullTargets(p = {}) {
    const yas = Number(p.yas || 30), kilo = Number(p.kilo || 70), boy = Number(p.boy || 170), k = p.cinsiyet === 'K';
    const actMap = { hareketsiz: 1.2, az: 1.375, orta: 1.55, yuksek: 1.725 };
    const af = actMap[p.aktivite || 'az'] || 1.375;
    const bmr = 10 * kilo + 6.25 * boy - 5 * yas + (k ? -161 : 5);
    const tdee = bmr * af;
    let hedef = tdee;
    if (yas >= 19) {
      if (p.hedef === 'ver') hedef = Math.max(k ? 1200 : 1500, tdee - 500);
      else if (p.hedef === 'al') hedef = tdee + 300;
    }
    const bki = boy ? rnd(kilo / ((boy / 100) ** 2), 1) : 0;
    const bkiD = yas < 19 ? 'Yaşa göre persentil' : (bki < 18.5 ? 'Zayıf' : bki < 25 ? 'Normal' : bki < 30 ? 'Fazla kilolu' : 'Obez');
    const kos = new Set(p.saglik || []);
    const prot = Math.round(kilo * (p.hedef === 'ver' ? 1.3 : p.hedef === 'al' ? 1.5 : 0.95));
    const yag = Math.round(hedef * 0.30 / 9);
    const karb = Math.round((hedef - prot * 4 - yag * 9) / 4);
    const na = (kos.has('hipertansiyon') || kos.has('kalp') || kos.has('bobrek') || yas < 14) ? 1500 : 2000;
    const t = {
      kcal: Math.round(hedef), protein: prot, yag, karb,
      doymus: Math.round(hedef * (kos.has('kolesterol') ? 0.07 : 0.10) / 9),
      seker: Math.round(hedef * (kos.has('diyabet') || kos.has('insulin_direnci') ? 0.05 : 0.10) / 4),
      lif: Math.max(25, Math.round(14 * hedef / 1000)), sodyum: na,
      kalsiyum: yas < 19 ? 1300 : 1000, demir: k && yas < 51 ? 18 : 8,
      magnezyum: k ? 320 : 420, cinko: k ? 8 : 11, potasyum: k ? 2600 : 3400,
      vitA: k ? 700 : 900, vitC: k ? 75 : 90, vitD: 15, vitE: 15,
      vitB1: k ? 1.1 : 1.2, vitB2: k ? 1.1 : 1.3, vitB6: 1.3, vitB12: 2.4, folat: 400,
    };
    return { enerji: { bmr: Math.round(bmr), tdee: Math.round(tdee), hedef_kcal: Math.round(hedef), bki, bki_durum: bkiD, notlar: [] }, hedefler: t };
  }

  function evalPerson(info, p = {}) {
    const warn = [], plus = []; let hard = false, pen = 0;
    const al = new Set(p.alerjiler || []), prof = info.profil, b = info.besin, fl = new Set(prof.bayraklar);
    for (const a of prof.alerjenler) if (al.has(a)) { hard = true; warn.push(`Alerjen: ${D().allergens[a] || a}`); }
    if (p.diyet === 'vegan' && !prof.vegan) { hard = true; warn.push('Vegan değil'); }
    if (p.diyet === 'vejetaryen' && !prof.vejetaryen) { hard = true; warn.push('Et/balık içerir'); }
    if (p.diyet === 'pesketaryen' && !prof.pesketaryen) { hard = true; warn.push('Et içerir'); }
    const k = new Set(p.saglik || []);
    if (k.has('colyak') && !prof.glutensiz) { hard = true; warn.push('Gluten içerir (çölyak)'); }
    if (k.has('laktoz') && !prof.laktozsuz) { pen += 3; warn.push('Süt ürünü içerir'); }
    if ((k.has('diyabet') || k.has('insulin_direnci')) && b.seker > 15) { pen += 4; warn.push(`Şeker yüksek (${Math.round(b.seker)} g)`); }
    if ((k.has('hipertansiyon') || k.has('kalp')) && b.sodyum > 700) { pen += 4; warn.push(`Sodyum yüksek (${Math.round(b.sodyum)} mg)`); }
    if ((k.has('kolesterol') || k.has('kalp')) && b.doymus > 8) { pen += 3; warn.push(`Doymuş yağ yüksek`); }
    if (k.has('gut') && fl.has('purin_yuksek')) { pen += 5; warn.push('Yüksek pürinli'); }
    if ((p.yas || 30) < 7 && fl.has('aci')) { pen += 2; warn.push('Küçük çocuk için acı'); }
    for (const d of (p.sevmedikleri || [])) if (info.keys.has(d)) { pen += 2.5; warn.push(`Sevmez: ${d}`); }
    if (k.has('anemi') && b.demir >= 4) plus.push('Demirden zengin');
    if (b.lif >= 6) plus.push('Yüksek lif');
    return { uygun: !hard, ceza: pen, uyarilar: warn, artilar: plus };
  }

  function evalGroup(recipe, people, ingMap, smap) {
    const comp = computeRecipe(recipe, ingMap), prof = recipeProfile(recipe, ingMap);
    const info = { profil: prof, besin: comp.porsiyon_besin, keys: new Set(recipe.malzemeler.map(l => l[0])) };
    let uygun = true, ceza = 0;
    const kisiler = people.map(u => {
      const r = evalPerson(info, u.profil || u);
      if (!r.uygun) uygun = false;
      ceza += r.ceza;
      return { id: u.id, ad: u.ad, uygun: r.uygun, ceza: rnd(r.ceza, 1), uyarilar: r.uyarilar, artilar: r.artilar };
    });
    const cov = stockCov(recipe, smap);
    let skor = 75 - (uygun ? 0 : 60) - Math.min(35, ceza * 3) + cov.oran * 15 + ((recipe.etiketler || []).includes('ekonomik') ? 5 : 0);
    return { uygun, skor: Math.max(0, Math.min(100, rnd(skor, 1))), maliyet_pp: comp.porsiyon_maliyet, stok_orani: cov.oran, kisiler, besin: comp.porsiyon_besin, profil: prof };
  }

  function stockCov(recipe, smap, servings = null) {
    const sc = servings ? servings / (recipe.porsiyon || 5) : 1;
    let tot = 0, have = 0;
    for (const l of recipe.malzemeler) {
      if (l[0] === 'su') continue;
      tot++;
      if ((smap[l[0]] || 0) >= Number(l[1]) * sc * 0.85) have++;
    }
    return { oran: tot ? rnd(have / tot, 2) : 1, mevcut: have, toplam: tot };
  }

  function inSeason(ms, month) {
    if (!ms) return true;
    const [a, b] = ms.split('-').map(Number);
    return a <= b ? (month >= a && month <= b) : (month >= a || month <= b);
  }

  function seasonalGuide() {
    const m = new Date().getMonth() + 1;
    const aylar = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const sebze = [], meyve = [], balik = [];
    for (const i of D().ingredients) {
      if (!i.mevsim || !inSeason(i.mevsim, m)) continue;
      if (i.grup === 'balik') balik.push({ key: i.key, ad: i.ad, fiyat_kg: i.fiyat_kg });
      else if (i.grup === 'meyve') meyve.push({ key: i.key, ad: i.ad, fiyat_kg: i.fiyat_kg });
      else if (['sebze', 'yaprak', 'kok'].includes(i.grup)) sebze.push({ key: i.key, ad: i.ad, fiyat_kg: i.fiyat_kg });
    }
    return { ay: m, ay_ad: aylar[m], not: m >= 5 && m <= 8 ? 'Av yasağı dönemi; kültür levrek/çipura tercih edin.' : 'Balık mevsimi açık! Marmara ve Kuzey Ege balıkları taze ve ekonomik.', sebze, meyve, balik };
  }

  function expiringInfo(db, days = 4) {
    const cut = addDays(isoToday(), days);
    const yak = db.stock.filter(s => s.miktar_g > 0 && s.skt && s.skt <= cut);
    if (!yak.length) return { yaklasan: [], oneriler: [] };
    const ekeys = new Set(yak.map(x => x.malzeme_key));
    const im = liveIngMap(db), sm = stockMap(db);
    const hits = [];
    for (const r of allRecipes(db)) {
      const common = [...new Set(r.malzemeler.map(l => l[0]).filter(k => ekeys.has(k)))];
      if (common.length) hits.push({ id: r.id, ad: r.ad, kategori: r.kategori, kurtarilan: common.map(k => im[k]?.ad || k), stok_orani: stockCov(r, sm).oran });
    }
    hits.sort((a, b) => b.kurtarilan.length - a.kurtarilan.length || b.stok_orani - a.stok_orani);
    return { yaklasan: yak, oneriler: hits.slice(0, 10) };
  }

  function currentUser(db) {
    const uid = Number(localStorage.getItem(SESS_KEY) || 0);
    const u = db.users.find(x => x.id === uid && x.aktif);
    if (!u) return null;
    const { pin, ...safe } = u;
    return safe;
  }

  function dailyNut(db, uid, tarih) {
    const u = db.users.find(x => x.id === uid) || db.users[0];
    const { enerji, hedefler } = fullTargets(u.profil);
    const logs = db.food_log.filter(x => x.user_id === u.id && x.tarih === tarih);
    const alinan = {}; D().nutrients.forEach(n => alinan[n] = 0);
    for (const l of logs) for (const n of D().nutrients) alinan[n] += Number(l.besin?.[n] || 0);
    Object.keys(alinan).forEach(k => alinan[k] = rnd(alinan[k], 1));
    const yuzde = {}; Object.keys(hedefler).forEach(k => yuzde[k] = hedefler[k] ? rnd(alinan[k] / hedefler[k] * 100, 1) : 0);
    const oneriler = [];
    const rem = Math.round(hedefler.kcal - alinan.kcal);
    if (rem > 300) oneriler.push(`Günlük enerji hedefinize ${rem} kcal kaldı.`);
    else if (rem < -200) oneriler.push(`Günlük enerji hedefi ${Math.abs(rem)} kcal aşıldı.`);
    if (yuzde.sodyum > 100) oneriler.push('Sodyum sınırı aşıldı; tuzsuz/salata tercih edin.');
    return { kullanici: { id: u.id, ad: u.ad, avatar: u.avatar }, tarih, enerji, hedefler, alinan, yuzde, kayitlar: logs, oneriler };
  }

  function upsertShopping(db, key, ad, g, reyon, tl, kaynak) {
    const ex = key && db.shopping.find(x => x.malzeme_key === key && !x.alindi);
    if (ex) { ex.miktar_g = rnd(ex.miktar_g + g, 1); ex.tahmini_tl = rnd((ex.tahmini_tl || 0) + tl, 2); return ex.id; }
    const id = nextId(db.shopping);
    db.shopping.push({ id, malzeme_key: key, ad, miktar_g: rnd(g, 1), reyon, tahmini_tl: rnd(tl, 2), alindi: 0, kaynak });
    return id;
  }

  function neededFromList(db, pairs, deduct = true) {
    const im = liveIngMap(db), rm = recipeMap(db), sm = deduct ? stockMap(db) : {};
    const need = {};
    for (const [rid, serv] of pairs) {
      const r = rm[rid]; if (!r) continue;
      const sc = Number(serv) / (r.porsiyon || 5);
      for (const l of r.malzemeler) if (l[0] !== 'su') need[l[0]] = (need[l[0]] || 0) + Number(l[1]) * sc;
    }
    const kalemler = []; let toplam = 0;
    for (const [k, g] of Object.entries(need)) {
      const ing = im[k]; if (!ing) continue;
      const eksik = deduct ? Math.max(0, g - (sm[k] || 0)) : g;
      if (eksik <= 0.5) continue;
      const tl = rnd(ing.fiyat_kg * eksik / 1000, 2);
      toplam += tl;
      kalemler.push({ malzeme_key: k, ad: ing.ad, reyon: ing.reyon, reyon_ad: D().reyonlar[ing.reyon] || ing.reyon, gereken_g: rnd(g, 1), stokta_g: rnd(sm[k] || 0, 1), eksik_g: rnd(eksik, 1), tahmini_tl: tl });
    }
    return { kalemler, toplam_tl: rnd(toplam, 2) };
  }

  function buildTimeline(db, eid) {
    const rm = recipeMap(db), items = db.event_items.filter(x => x.event_id === eid);
    const out = [
      ['2 gün önce', 'Alışveriş listesini kontrol et ve kuru gıdaları al', 'Bakliyat, içecek ve uzun ömürlü ürünleri temin edin.'],
      ['1 gün önce (akşam)', 'Taze sebze/et/balık alışverişi ve ön hazırlık', 'Bakliyat ıslatma ve marinasyon işlemlerini yapın.'],
    ];
    for (const it of items) {
      const r = rm[it.recipe_id]; if (!r) continue;
      const onc = r.onceden_saat || 0;
      if (onc >= 12) out.push(['1 gün önce', `${r.ad} (${it.porsiyon} pors.) pişir & soğut`, 'Dinlendikçe lezzeti artar.']);
      else if (onc >= 3) out.push(['Aynı gün (4-6 saat önce)', `${r.ad} (${it.porsiyon} pors.) hazırla`, 'Servis öncesi ısıtılabilir.']);
      else out.push(['Servisten 45 dk önce', `${r.ad} (${it.porsiyon} pors.) son pişirme`, 'Taze/sıcak servis edilmeli.']);
    }
    out.push(['Servisten 1 saat önce', 'Sofra düzeni ve soğuk mezeler', 'Servis tabaklarını ve içecekleri hazırlayın.']);
    return out;
  }

  // ------------------------------------------------------------------ ROUTER
  async function handle(urlStr, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const u = new URL(urlStr, 'http://sef.local');
    const path = u.pathname;
    const qs = Object.fromEntries(u.searchParams.entries());
    const body = opts.body ? (typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body) : {};
    const db = loadDB();
    const im = liveIngMap(db);
    const rm = recipeMap(db);
    const cur = currentUser(db);

    if (method === 'GET' && path === '/api/meta') {
      return {
        ...db.settings, kategoriler: D().categories, ogunler: D().meals, yontemler: D().methods,
        saglik_kosullari: D().health_conditions, alerjenler: D().allergens, diyetler: D().diets,
        roller: D().roles, reyonlar: D().reyonlar, besin_bilgi: D().nutrient_info, besin_sirasi: D().nutrients,
        davet_turleri: D().davet_turleri,
        kullanicilar: db.users.filter(x => x.aktif).map(({ pin, ...s }) => s),
        mevcut_kullanici: cur,
      };
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const rl = JSON.parse(localStorage.getItem(RL_KEY) || '{}');
      const key = String(body.user_id);
      const now = Date.now();
      if (rl[key]?.until > now) throw new Error(`Çok fazla hatalı deneme. ${Math.ceil((rl[key].until - now) / 1000)} saniye bekleyin.`);
      const usr = db.users.find(x => x.id === Number(body.user_id) && x.aktif);
      if (!usr) throw new Error('Kullanıcı bulunamadı');
      if (usr.pin && String(body.pin || '') !== String(usr.pin)) {
        const c = (rl[key]?.c || 0) + 1;
        rl[key] = { c, until: c >= MAX_ATTEMPTS ? now + LOCK_MS : 0 };
        localStorage.setItem(RL_KEY, JSON.stringify(rl));
        throw new Error(c >= MAX_ATTEMPTS ? 'PIN hatalı. 5 dakika kilitlendi.' : `PIN hatalı (${MAX_ATTEMPTS - c} hak kaldı).`);
      }
      delete rl[key]; localStorage.setItem(RL_KEY, JSON.stringify(rl));
      localStorage.setItem(SESS_KEY, String(usr.id));
      const { pin, ...safe } = usr;
      return { token: 'offline', kullanici: safe };
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      localStorage.removeItem(SESS_KEY);
      return { ok: true };
    }

    if (method === 'GET' && path === '/api/dashboard') {
      const t = isoToday(), mp = t.slice(0, 7);
      const bugun = db.plan_items.filter(x => x.tarih === t).map(it => {
        const r = rm[it.recipe_id]; const c = r ? computeRecipe(r, im, it.porsiyon) : null;
        return { ...it, tarif_ad: r?.ad, kategori: r?.kategori, maliyet: c?.maliyet || 0, kcal_pp: Math.round(c?.porsiyon_besin.kcal || 0) };
      });
      const sm = stockMap(db);
      const dusuk = Object.entries(db.stock_min || {}).filter(([k, mg]) => (sm[k] || 0) < mg).map(([k, mg]) => ({ malzeme_key: k, ad: im[k]?.ad || k, stok_g: Math.round(sm[k] || 0), min_g: Math.round(mg) }));
      const harc = rnd(db.expenses.filter(e => e.tarih.startsWith(mp)).reduce((a, x) => a + Number(x.tutar), 0), 2);
      const hedef = Number(db.settings.aylik_butce || 22000);
      const openShop = db.shopping.filter(x => !x.alindi);
      return {
        tarih: t, bugun_plan: bugun,
        yaklasan_davetler: db.events.filter(e => e.tarih >= t && e.durum !== 'iptal').slice(0, 4),
        skt_uyari: expiringInfo(db, 4), dusuk_stok: dusuk,
        butce: { ay: mp, hedef, harcanan: harc, kalan: rnd(hedef - harc, 2), yuzde: hedef ? rnd(harc / hedef * 100, 1) : 0 },
        alisveris_ozet: { adet: openShop.length, tahmini_tl: rnd(openShop.reduce((a, x) => a + Number(x.tahmini_tl || 0), 0), 2) },
        mevsim: seasonalGuide(),
        gunluk_beslenme: dailyNut(db, cur?.id || 1, t),
        istatistik: { tarif_sayisi: Object.keys(rm).length, malzeme_sayisi: Object.keys(im).length, stok_kalem: db.stock.filter(x => x.miktar_g > 0).length },
      };
    }

    if (method === 'GET' && path === '/api/ingredients') {
      const sm = stockMap(db);
      return { malzemeler: Object.values(im).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(i => ({ ...i, stok_g: rnd(sm[i.key] || 0, 1) })) };
    }

    if (method === 'PUT' && path.startsWith('/api/prices/')) {
      const key = path.split('/').pop();
      db.prices[key] = Number(body.fiyat_kg); saveDB(db); return { ok: true };
    }

    if (method === 'GET' && path === '/api/recipes') {
      const sm = stockMap(db), q = (qs.q || '').toLowerCase(), favSet = new Set(db.favorites.filter(f => f.user_id === cur?.id).map(f => f.recipe_id));
      const fam = qs.aile_uygun === '1' ? db.users.filter(x => x.aktif) : null;
      let items = [];
      for (const r of allRecipes(db)) {
        if (qs.kategori && r.kategori !== qs.kategori) continue;
        if (qs.bolge && !r.bolge.toLowerCase().includes(qs.bolge.toLowerCase())) continue;
        if (qs.favori === '1' && !favSet.has(r.id)) continue;
        if (q) {
          const hay = (r.ad + ' ' + r.bolge + ' ' + r.malzemeler.map(l => im[l[0]]?.ad || l[0]).join(' ')).toLowerCase();
          if (!hay.includes(q)) continue;
        }
        const comp = computeRecipe(r, im), prof = recipeProfile(r, im), cov = stockCov(r, sm);
        if (qs.diyet && !prof[qs.diyet]) continue;
        if (fam && !evalGroup(r, fam, im, sm).uygun) continue;
        const rts = db.ratings.filter(x => x.recipe_id === r.id);
        const puan = rts.length ? rnd(rts.reduce((a, x) => a + x.puan, 0) / rts.length, 1) : 0;
        items.push({ id: r.id, ad: r.ad, kategori: r.kategori, bolge: r.bolge, ogun: r.ogun, porsiyon: r.porsiyon, sure_dk: (r.hazirlik_dk || 0) + (r.pisirme_dk || 0), zorluk: r.zorluk, yontem: r.yontem, etiketler: r.etiketler || [], kcal: Math.round(comp.porsiyon_besin.kcal), protein: rnd(comp.porsiyon_besin.protein, 1), maliyet_pp: comp.porsiyon_maliyet, stok_orani: cov.oran, profil: prof, puan, favori: favSet.has(r.id) });
      }
      const s = qs.sirala || 'ad';
      if (s === 'ucuz') items.sort((a, b) => a.maliyet_pp - b.maliyet_pp);
      else if (s === 'stok') items.sort((a, b) => b.stok_orani - a.stok_orani || a.maliyet_pp - b.maliyet_pp);
      else if (s === 'hizli') items.sort((a, b) => a.sure_dk - b.sure_dk);
      else if (s === 'kalori') items.sort((a, b) => a.kcal - b.kcal);
      else if (s === 'puan') items.sort((a, b) => b.puan - a.puan);
      else items.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
      return { toplam: items.length, tarifler: items };
    }

    if (method === 'POST' && path === '/api/recipes') {
      const id = 'ozel_' + Date.now().toString(36);
      db.custom_recipes.push({ id, ...body, ozel: true }); saveDB(db); return { id };
    }

    let m;
    if ((m = path.match(/^\/api\/recipes\/([a-zA-Z0-9_]+)$/)) && method === 'GET') {
      const r = rm[m[1]]; if (!r) throw new Error('Tarif bulunamadı');
      const serv = Number(qs.porsiyon) || r.porsiyon, tuz = qs.tuz !== undefined ? Number(qs.tuz) : 1;
      const sm = stockMap(db), fam = db.users.filter(x => x.aktif);
      return {
        tarif: r, hesap: computeRecipe(r, im, serv, tuz), profil: recipeProfile(r, im),
        yontem_bilgi: D().methods[r.yontem] || {}, stok_uyumu: stockCov(r, sm, serv),
        aile_uygunluk: evalGroup(r, fam, im, sm),
        degerlendirmeler: db.ratings.filter(x => x.recipe_id === r.id),
        favori: db.favorites.some(f => f.user_id === cur?.id && f.recipe_id === r.id),
      };
    }
    if ((m = path.match(/^\/api\/recipes\/([a-zA-Z0-9_]+)\/favorite$/)) && method === 'POST') {
      const idx = db.favorites.findIndex(f => f.user_id === cur?.id && f.recipe_id === m[1]);
      if (idx >= 0) { db.favorites.splice(idx, 1); saveDB(db); return { favori: false }; }
      db.favorites.push({ user_id: cur?.id, recipe_id: m[1] }); saveDB(db); return { favori: true };
    }
    if ((m = path.match(/^\/api\/recipes\/([a-zA-Z0-9_]+)\/rate$/)) && method === 'POST') {
      db.ratings = db.ratings.filter(x => !(x.user_id === cur?.id && x.recipe_id === m[1]));
      db.ratings.push({ user_id: cur?.id, user_ad: cur?.ad, avatar: cur?.avatar, recipe_id: m[1], puan: Number(body.puan || 5), yorum: body.yorum || '', tarih: isoToday() });
      saveDB(db); return { ok: true };
    }

    // ------------------------------------------------------------------ PLAN
    if (method === 'GET' && path === '/api/plan') {
      const start = qs.start || isoToday(), days = Number(qs.days || 7), end = addDays(start, days - 1);
      const rows = db.plan_items.filter(x => x.tarih >= start && x.tarih <= end).map(it => {
        const r = rm[it.recipe_id], c = r ? computeRecipe(r, im, it.porsiyon) : null;
        return { ...it, tarif_ad: r?.ad, kategori: r?.kategori, maliyet: c?.maliyet || 0, kcal_pp: Math.round(c?.porsiyon_besin.kcal || 0) };
      });
      return { baslangic: start, bitis: end, ogeler: rows };
    }
    if (method === 'POST' && path === '/api/plan/suggest') {
      const start = body.baslangic || isoToday(), days = Number(body.gun_sayisi || 7), ogunler = body.ogunler || ['kahvalti', 'ogle', 'aksam'];
      const sm = body.stok_oncelik ? stockMap(db) : {}, fam = db.users.filter(x => x.aktif), pors = 5;
      const scored = allRecipes(db).map(r => [r, evalGroup(r, fam, im, sm)]);
      const pick = (cats, used) => {
        let pool = scored.filter(([r, e]) => cats.includes(r.kategori) && e.uygun && !used.has(r.id));
        if (!pool.length) pool = scored.filter(([r]) => cats.includes(r.kategori));
        pool.sort((a, b) => b[1].skor - a[1].skor);
        const top = pool.slice(0, 6);
        return top[Math.floor(Math.random() * top.length)] || null;
      };
      const used = new Set(), gunler = [];
      const rot = [['ana_tavuk', 'sebze'], ['baklagil'], ['ana_balik'], ['ana_et'], ['sebze', 'zeytinyagli'], ['ana_tavuk'], ['ana_et', 'hamur']];
      for (let i = 0; i < days; i++) {
        const dt = addDays(start, i), ogeler = []; let cost = 0, kcal = 0;
        const push = (og, kurs, pair) => {
          if (!pair) return;
          const [r, e] = pair; used.add(r.id);
          const mly = rnd(e.maliyet_pp * pors, 2); cost += mly; kcal += e.besin.kcal;
          ogeler.push({ tarih: dt, ogun: og, kurs, recipe_id: r.id, ad: r.ad, porsiyon: pors, maliyet: mly, kcal: Math.round(e.besin.kcal) });
        };
        if (ogunler.includes('kahvalti')) push('kahvalti', 'kahvalti', pick(['kahvalti'], used));
        if (ogunler.includes('ogle')) { push('ogle', 'ana', pick(['zeytinyagli', 'sebze', 'baklagil', 'hamur'], used)); push('ogle', 'salata', pick(['salata_meze'], used)); }
        if (ogunler.includes('aksam')) { push('aksam', 'corba', pick(['corba'], used)); push('aksam', 'ana', pick(rot[i % rot.length], used)); push('aksam', 'yan', pick(['pilav_makarna', 'salata_meze'], used)); }
        gunler.push({ tarih: dt, ogeler, tahmini_maliyet: rnd(cost, 2), kisi_basi_kcal: Math.round(kcal) });
      }
      return { baslangic: start, gun_sayisi: days, porsiyon: pors, toplam_maliyet: rnd(gunler.reduce((a, x) => a + x.tahmini_maliyet, 0), 2), gunler };
    }
    if (method === 'POST' && path === '/api/plan/apply') {
      if (body.uzerine_yaz) {
        const dts = new Set((body.gunler || []).map(g => g.tarih));
        db.plan_items = db.plan_items.filter(x => !(dts.has(x.tarih) && x.durum === 'planli'));
      }
      let n = 0;
      for (const g of (body.gunler || [])) for (const it of (g.ogeler || [])) {
        db.plan_items.push({ id: nextId(db.plan_items), tarih: it.tarih, ogun: it.ogun, kurs: it.kurs || 'ana', recipe_id: it.recipe_id, porsiyon: Number(it.porsiyon || 5), durum: 'planli', notu: '' }); n++;
      }
      saveDB(db); return { ok: true, eklenen: n };
    }
    if (method === 'POST' && path === '/api/plan/item') {
      const id = nextId(db.plan_items);
      db.plan_items.push({ id, tarih: body.tarih || isoToday(), ogun: body.ogun || 'aksam', kurs: 'ana', recipe_id: body.recipe_id, porsiyon: Number(body.porsiyon || 5), durum: 'planli', notu: '' });
      saveDB(db); return { id };
    }
    if ((m = path.match(/^\/api\/plan\/item\/(\d+)$/))) {
      const pid = Number(m[1]), it = db.plan_items.find(x => x.id === pid);
      if (method === 'DELETE') { db.plan_items = db.plan_items.filter(x => x.id !== pid); saveDB(db); return { ok: true }; }
      if (method === 'PUT' && it) {
        const was = it.durum; it.durum = body.durum || it.durum;
        if (it.durum === 'pisti' && was !== 'pisti') {
          const r = rm[it.recipe_id];
          if (r && body.stok_dus !== false) {
            const sc = it.porsiyon / (r.porsiyon || 5);
            for (const l of r.malzemeler) {
              let rem = Number(l[1]) * sc;
              for (const s of db.stock.filter(x => x.malzeme_key === l[0] && x.miktar_g > 0)) {
                const take = Math.min(s.miktar_g, rem); s.miktar_g = rnd(s.miktar_g - take, 1); rem -= take; if (rem <= 0) break;
              }
            }
          }
          if (r && body.gunluge_ekle !== false) {
            const c = computeRecipe(r, im);
            for (const u of db.users.filter(x => x.aktif)) {
              db.food_log.push({ id: nextId(db.food_log), user_id: u.id, tarih: it.tarih, ogun: it.ogun, recipe_id: r.id, ad: r.ad, porsiyon: 1, besin: c.porsiyon_besin });
            }
          }
        }
        saveDB(db); return { ok: true };
      }
    }
    if (method === 'POST' && path === '/api/plan/to-shopping') {
      const start = body.baslangic || isoToday(), end = addDays(start, Number(body.gun_sayisi || 7) - 1);
      const rows = db.plan_items.filter(x => x.tarih >= start && x.tarih <= end && x.durum === 'planli');
      const res = neededFromList(db, rows.map(r => [r.recipe_id, r.porsiyon]), body.stok_dus !== false);
      if (body.listeye_ekle) { res.kalemler.forEach(k => upsertShopping(db, k.malzeme_key, k.ad, k.eksik_g, k.reyon, k.tahmini_tl, `Menü (${start})`)); saveDB(db); }
      return res;
    }

    // ------------------------------------------------------------------ EVENTS & GUESTS
    if (method === 'GET' && path === '/api/guests') return { misafirler: db.guests };
    if (method === 'POST' && path === '/api/guests') { const id = nextId(db.guests); db.guests.push({ id, ...body }); saveDB(db); return { id }; }
    if ((m = path.match(/^\/api\/guests\/(\d+)$/)) && method === 'DELETE') { db.guests = db.guests.filter(x => x.id !== Number(m[1])); saveDB(db); return { ok: true }; }

    if (method === 'GET' && path === '/api/events') {
      return { davetler: db.events.map(ev => {
        const its = db.event_items.filter(x => x.event_id === ev.id);
        const cost = its.reduce((a, it) => a + (rm[it.recipe_id] ? computeRecipe(rm[it.recipe_id], im, it.porsiyon).maliyet : 0), 0);
        return { ...ev, yemek_sayisi: its.length, misafir_sayisi: db.event_guests.filter(x => x.event_id === ev.id).length, tahmini_maliyet: rnd(cost, 2) };
      }) };
    }
    if (method === 'POST' && path === '/api/events/suggest') {
      const gids = new Set((body.misafir_idler || []).map(Number));
      const people = [...db.users.filter(x => x.aktif), ...db.guests.filter(g => gids.has(g.id))];
      const pors = Math.max(2, rnd(Number(body.yetiskin || 8) + Number(body.cocuk || 2) * 0.6, 1));
      const sm = stockMap(db), tpl = D().event_templates[body.tur] || D().event_templates.aksam_yemegi;
      const scored = allRecipes(db).map(r => [r, evalGroup(r, people, im, sm)]);
      const used = new Set(), ogeler = []; let total = 0;
      for (const [kurs, cats, cnt] of tpl) {
        for (let i = 0; i < cnt; i++) {
          let pool = scored.filter(([r, e]) => cats.includes(r.kategori) && e.uygun && !used.has(r.id));
          if (!pool.length) pool = scored.filter(([r]) => cats.includes(r.kategori) && !used.has(r.id));
          pool.sort((a, b) => b[1].skor - a[1].skor);
          const pick = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
          if (!pick) continue;
          const [r, e] = pick; used.add(r.id);
          const cost = rnd(e.maliyet_pp * pors, 2); total += cost;
          ogeler.push({ kurs, recipe_id: r.id, ad: r.ad, porsiyon: pors, maliyet: cost, uyarilar: e.kisiler.filter(k => k.uyarilar.length).map(k => `${k.ad}: ${k.uyarilar.join(', ')}`) });
        }
      }
      return { tur: body.tur, porsiyon: pors, tahmini_maliyet: rnd(total, 2), butce: body.butce || null, butce_fark: body.butce ? rnd(body.butce - total, 2) : null, ogeler };
    }
    if (method === 'POST' && path === '/api/events') {
      const id = nextId(db.events);
      db.events.push({ id, ad: body.ad || 'Davet', tarih: body.tarih || isoToday(), saat: body.saat || '19:00', tur: body.tur || 'aksam_yemegi', yetiskin: Number(body.yetiskin || 8), cocuk: Number(body.cocuk || 2), butce: Number(body.butce || 0), durum: 'planlaniyor', notlar: '' });
      (body.misafir_idler || []).forEach(gid => db.event_guests.push({ event_id: id, guest_id: Number(gid) }));
      (body.ogeler || []).forEach(it => db.event_items.push({ id: nextId(db.event_items), event_id: id, kurs: it.kurs || 'ana', recipe_id: it.recipe_id, porsiyon: Number(it.porsiyon || 10) }));
      buildTimeline(db, id).forEach(([z, bas, ac]) => db.event_tasks.push({ id: nextId(db.event_tasks), event_id: id, zaman: z, baslik: bas, aciklama: ac, atanan: null, tamam: 0 }));
      saveDB(db); return { id };
    }
    if ((m = path.match(/^\/api\/events\/(\d+)$/))) {
      const eid = Number(m[1]);
      if (method === 'DELETE') {
        db.events = db.events.filter(x => x.id !== eid);
        db.event_guests = db.event_guests.filter(x => x.event_id !== eid);
        db.event_items = db.event_items.filter(x => x.event_id !== eid);
        db.event_tasks = db.event_tasks.filter(x => x.event_id !== eid);
        saveDB(db); return { ok: true };
      }
      if (method === 'GET') {
        const ev = db.events.find(x => x.id === eid); if (!ev) throw new Error('Bulunamadı');
        const gids = new Set(db.event_guests.filter(x => x.event_id === eid).map(x => x.guest_id));
        const guests = db.guests.filter(g => gids.has(g.id));
        const people = [...db.users.filter(x => x.aktif), ...guests], sm = stockMap(db);
        let tot = 0;
        const ogeler = db.event_items.filter(x => x.event_id === eid).map(it => {
          const r = rm[it.recipe_id], c = r ? computeRecipe(r, im, it.porsiyon) : null, eg = r ? evalGroup(r, people, im, sm) : null;
          tot += c?.maliyet || 0;
          return { ...it, tarif_ad: r?.ad, maliyet: c?.maliyet || 0, uyarilar: (eg?.kisiler || []).filter(k => k.uyarilar.length).map(k => `${k.ad}: ${k.uyarilar.join(', ')}`) };
        });
        return { davet: { ...ev, misafirler: guests, ogeler, gorevler: db.event_tasks.filter(x => x.event_id === eid), tahmini_maliyet: rnd(tot, 2) } };
      }
    }
    if ((m = path.match(/^\/api\/events\/(\d+)\/items\/(\d+)$/)) && method === 'DELETE') {
      db.event_items = db.event_items.filter(x => x.id !== Number(m[2])); saveDB(db); return { ok: true };
    }
    if ((m = path.match(/^\/api\/events\/(\d+)\/generate-timeline$/)) && method === 'POST') {
      const eid = Number(m[1]);
      db.event_tasks = db.event_tasks.filter(x => x.event_id !== eid);
      buildTimeline(db, eid).forEach(([z, bas, ac]) => db.event_tasks.push({ id: nextId(db.event_tasks), event_id: eid, zaman: z, baslik: bas, aciklama: ac, atanan: null, tamam: 0 }));
      saveDB(db); return { ok: true };
    }
    if ((m = path.match(/^\/api\/events\/(\d+)\/tasks\/(\d+)$/)) && method === 'PUT') {
      const t = db.event_tasks.find(x => x.id === Number(m[2]));
      if (t) { if (body.tamam !== undefined) t.tamam = body.tamam ? 1 : 0; if (body.atanan !== undefined) t.atanan = body.atanan; saveDB(db); }
      return { ok: true };
    }
    if ((m = path.match(/^\/api\/events\/(\d+)\/to-shopping$/)) && method === 'POST') {
      const eid = Number(m[1]), ev = db.events.find(x => x.id === eid);
      const its = db.event_items.filter(x => x.event_id === eid);
      const res = neededFromList(db, its.map(i => [i.recipe_id, i.porsiyon]), body.stok_dus !== false);
      if (body.listeye_ekle) { res.kalemler.forEach(k => upsertShopping(db, k.malzeme_key, k.ad, k.eksik_g, k.reyon, k.tahmini_tl, `Davet: ${ev?.ad || eid}`)); saveDB(db); }
      return res;
    }

    // ------------------------------------------------------------------ STOCK & SHOPPING & BUDGET
    if (method === 'GET' && path === '/api/stock') {
      const t = new Date(isoToday());
      return { stok: db.stock.filter(x => x.miktar_g > 0).map(s => ({ ...s, min_g: db.stock_min[s.malzeme_key] || 0, kalan_gun: s.skt ? Math.round((new Date(s.skt) - t) / 86400000) : null })), esikler: db.stock_min };
    }
    if (method === 'GET' && path === '/api/stock/expiring') return expiringInfo(db, Number(qs.gun || 4));
    if (method === 'POST' && path === '/api/stock') {
      const ing = im[body.malzeme_key];
      const id = nextId(db.stock);
      db.stock.push({ id, malzeme_key: body.malzeme_key || '', ad: body.ad || ing?.ad || 'Ürün', miktar_g: Number(body.miktar_g || 100), konum: body.konum || 'Kiler', skt: body.skt || '', notu: body.notu || '' });
      saveDB(db); return { id };
    }
    if ((m = path.match(/^\/api\/stock\/(\d+)$/))) {
      const sid = Number(m[1]);
      if (method === 'PUT') { const s = db.stock.find(x => x.id === sid); if (s) { s.miktar_g = Number(body.miktar_g); saveDB(db); } return { ok: true }; }
      if (method === 'DELETE') { db.stock = db.stock.filter(x => x.id !== sid); saveDB(db); return { ok: true }; }
    }

    if (method === 'GET' && path === '/api/shopping') {
      const rows = db.shopping.map(x => ({ ...x, reyon_ad: D().reyonlar[x.reyon] || x.reyon }));
      return { kalemler: rows, acik_toplam_tl: rnd(rows.filter(x => !x.alindi).reduce((a, x) => a + Number(x.tahmini_tl || 0), 0), 2) };
    }
    if (method === 'POST' && path === '/api/shopping') {
      const ing = im[body.malzeme_key], g = Number(body.miktar_g || 500);
      const id = upsertShopping(db, body.malzeme_key || '', body.ad || ing?.ad || 'Ürün', g, ing?.reyon || 'bakkal', ing ? rnd(ing.fiyat_kg * g / 1000, 2) : 0, 'Manuel');
      saveDB(db); return { id };
    }
    if (method === 'POST' && path === '/api/shopping/checkout') {
      const bought = db.shopping.filter(x => x.alindi);
      if (!bought.length) throw new Error('Alındı işaretli ürün yok');
      const tutar = Number(body.tutar || bought.reduce((a, x) => a + Number(x.tahmini_tl || 0), 0));
      bought.forEach(x => db.stock.push({ id: nextId(db.stock), malzeme_key: x.malzeme_key, ad: x.ad, miktar_g: x.miktar_g, konum: 'Kiler', skt: '', notu: 'Alışverişten' }));
      if (tutar > 0) db.expenses.push({ id: nextId(db.expenses), tarih: isoToday(), tutar: rnd(tutar, 2), kategori: 'market', aciklama: `Alışveriş (${bought.length} kalem)`, user_id: cur?.id });
      db.shopping = db.shopping.filter(x => !x.alindi);
      saveDB(db); return { ok: true, aktarilan: bought.length, tutar: rnd(tutar, 2) };
    }
    if ((m = path.match(/^\/api\/shopping\/(\d+)$/))) {
      const sid = Number(m[1]);
      if (method === 'PUT') { const s = db.shopping.find(x => x.id === sid); if (s) { s.alindi = body.alindi ? 1 : 0; saveDB(db); } return { ok: true }; }
      if (method === 'DELETE') { db.shopping = db.shopping.filter(x => x.id !== sid); saveDB(db); return { ok: true }; }
    }

    if (method === 'GET' && path === '/api/expenses') {
      const ay = qs.ay || isoToday().slice(0, 7);
      const rows = db.expenses.filter(e => e.tarih.startsWith(ay));
      const kd = {}; rows.forEach(r => kd[r.kategori] = rnd((kd[r.kategori] || 0) + Number(r.tutar), 2));
      const top = rnd(rows.reduce((a, x) => a + Number(x.tutar), 0), 2), hedef = Number(db.settings.aylik_butce || 22000);
      return { ay, hedef, toplam: top, kalan: rnd(hedef - top, 2), kategori_dagilim: kd, harcamalar: rows };
    }
    if (method === 'POST' && path === '/api/expenses') {
      const id = nextId(db.expenses); db.expenses.push({ id, tarih: body.tarih || isoToday(), tutar: Number(body.tutar), kategori: body.kategori || 'market', aciklama: body.aciklama || '', user_id: cur?.id }); saveDB(db); return { id };
    }
    if ((m = path.match(/^\/api\/expenses\/(\d+)$/)) && method === 'DELETE') { db.expenses = db.expenses.filter(x => x.id !== Number(m[1])); saveDB(db); return { ok: true }; }
    if (method === 'PUT' && path === '/api/settings') { Object.assign(db.settings, body); saveDB(db); return { ok: true }; }

    // ------------------------------------------------------------------ NUTRITION & USERS & BACKUP
    if (method === 'GET' && path === '/api/nutrition/daily') return dailyNut(db, Number(qs.user_id || cur?.id || 1), qs.tarih || isoToday());
    if (method === 'POST' && path === '/api/nutrition/log') {
      const r = rm[body.recipe_id]; if (!r) throw new Error('Tarif bulunamadı');
      const c = computeRecipe(r, im), pors = Number(body.porsiyon || 1), besin = {};
      D().nutrients.forEach(n => besin[n] = rnd((c.porsiyon_besin[n] || 0) * pors, 2));
      const id = nextId(db.food_log);
      db.food_log.push({ id, user_id: Number(body.user_id || cur?.id || 1), tarih: body.tarih || isoToday(), ogun: body.ogun || 'aksam', recipe_id: r.id, ad: r.ad, porsiyon: pors, besin });
      saveDB(db); return { id, besin };
    }
    if ((m = path.match(/^\/api\/nutrition\/log\/(\d+)$/)) && method === 'DELETE') { db.food_log = db.food_log.filter(x => x.id !== Number(m[1])); saveDB(db); return { ok: true }; }
    if (method === 'GET' && path === '/api/nutrition/compare') {
      const ing = im[qs.key || 'ispanak'], g = Number(qs.gram || 100);
      if (!ing) throw new Error('Malzeme bulunamadı');
      const karsilastirma = Object.entries(D().methods).map(([mk, md]) => {
        const c = computeRecipe({ porsiyon: 1, yontem: mk, malzemeler: [[ing.key, g]] }, im);
        return { yontem: mk, ad: md.ad, aciklama: md.aciklama, pismis_gram: c.pismis_agirlik, besin: c.porsiyon_besin, degisim: c.degisim_yuzde };
      });
      return { malzeme: ing, gram: g, karsilastirma };
    }

    if (method === 'GET' && path === '/api/users') {
      return { kullanicilar: db.users.filter(x => x.aktif).map(({ pin, ...u }) => ({ ...u, ...fullTargets(u.profil) })) };
    }
    if (method === 'POST' && path === '/api/users') {
      const id = nextId(db.users); db.users.push({ id, ad: body.ad, avatar: body.avatar || '🧑', renk: '#2f6b4f', pin: body.pin || '1234', roller: body.roller || ['yiyen'], giris_yapar: 1, aktif: 1, profil: body.profil || {} }); saveDB(db); return { id };
    }
    if ((m = path.match(/^\/api\/users\/(\d+)$/)) && method === 'PUT') {
      const usr = db.users.find(x => x.id === Number(m[1]));
      if (usr) { Object.assign(usr, { ad: body.ad ?? usr.ad, avatar: body.avatar ?? usr.avatar, roller: body.roller ?? usr.roller, profil: body.profil ?? usr.profil }); if (body.yeni_pin) usr.pin = String(body.yeni_pin); saveDB(db); }
      return { ok: true };
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/weight$/)) && method === 'POST') {
      const usr = db.users.find(x => x.id === Number(m[1]));
      if (usr) { usr.profil.kilo = Number(body.kilo); db.weight_log.push({ user_id: usr.id, tarih: isoToday(), kilo: Number(body.kilo) }); saveDB(db); }
      return { ok: true };
    }
    if (method === 'GET' && path === '/api/backup') return db;
    if (method === 'POST' && path === '/api/restore') { saveDB(body); return { ok: true }; }

    throw new Error('Offline endpoint bulunamadı: ' + path);
  }

  window.SEF_OFFLINE = { handle };
})();
