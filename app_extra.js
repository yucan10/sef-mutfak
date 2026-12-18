// ŞEF — Stok, Alışveriş, Bütçe, Beslenme/Pişirme Bilimi ve Aile/Roller Sayfaları

// ============================================================================
// 5. STOK & KİLER
// ============================================================================
async function renderStock() {
  const el = $('#page-content');
  const [st, exp, ings] = await Promise.all([api('/api/stock'), api('/api/stock/expiring?gun=5'), loadIngredients()]);
  const ingOpts = ings.map(i => `<option value="${i.key}">${esc(i.ad)}</option>`).join('');

  el.innerHTML = `
    <div class="grid g-2 mb">
      <div class="card">
        <h3>➕ Kiler / Buzdolabına Malzeme Ekle</h3>
        <div class="grid g-2 mt">
          <div><label class="fld">Malzeme</label><select id="st-key" class="select">${ingOpts}</select></div>
          <div><label class="fld">Miktar (gram / ml)</label><input id="st-g" type="number" class="input" value="500" /></div>
          <div><label class="fld">Konum</label>
            <select id="st-loc" class="select"><option>Buzdolabı</option><option>Kiler</option><option>Dondurucu</option><option>Baharatlık</option></select>
          </div>
          <div><label class="fld">Son Kullanma Tarihi (SKT)</label><input id="st-skt" type="date" class="input" /></div>
        </div>
        <div class="row mt"><button class="btn btn-primary" onclick="addStockItem()">Stoğa Ekle</button></div>
      </div>

      <div class="card">
        <h3>♻️ SKT Yaklaşanlarla Ne Pişirebilirim?</h3>
        ${exp.yaklasan.length ? `
          <div class="row mb">${exp.yaklasan.map(x => `<span class="badge b-danger">${esc(x.ad)} (${esc(x.skt)})</span>`).join('')}</div>
          ${exp.oneriler.slice(0, 4).map(r => `
            <div class="meal-item" style="margin-bottom:6px;cursor:pointer" onclick="openRecipeModal('${r.id}')">
              <div><strong>${esc(r.ad)}</strong><div class="small muted">Kurtarır: ${r.kurtarilan.map(esc).join(', ')}</div></div>
              <span class="badge b-ok">%${Math.round(r.stok_orani * 100)} stokta</span>
            </div>
          `).join('')}
        ` : '<p class="muted">Önümüzdeki 5 gün içinde SKT yaklaşan ürün bulunmuyor.</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h3>🧺 Mevcut Stok (${st.stok.length} kalem)</h3></div>
      <table class="table">
        <thead><tr><th>Malzeme</th><th>Konum</th><th>Miktar</th><th>SKT</th><th>Not</th><th>İşlem</th></tr></thead>
        <tbody>
          ${st.stok.map(s => {
            const sktBadge = s.kalan_gun === null ? '<span class="muted">—</span>'
              : (s.kalan_gun <= 3 ? `<span class="badge b-danger">${esc(s.skt)} (${s.kalan_gun} gün!)</span>`
                : (s.kalan_gun <= 10 ? `<span class="badge b-warn">${esc(s.skt)} (${s.kalan_gun} gün)</span>` : `<span class="small">${esc(s.skt)}</span>`));
            return `
              <tr>
                <td><strong>${esc(s.ad)}</strong>${s.min_g && s.miktar_g < s.min_g ? ' <span class="badge b-warn">Azaldı</span>' : ''}</td>
                <td><span class="badge">${esc(s.konum)}</span></td>
                <td class="mono">${fmtG(s.miktar_g)}</td>
                <td>${sktBadge}</td>
                <td class="small muted">${esc(s.notu)}</td>
                <td class="row">
                  <button class="btn btn-sm" onclick="editStockQty(${s.id}, ${s.miktar_g})">Düzenle</button>
                  <button class="btn btn-sm btn-danger" onclick="delStock(${s.id})">✕</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function addStockItem() {
  await api('/api/stock', {
    method: 'POST',
    body: { malzeme_key: $('#st-key').value, miktar_g: Number($('#st-g').value), konum: $('#st-loc').value, skt: $('#st-skt').value },
  });
  S.ingredients = null;
  toast('Stok güncellendi!');
  renderStock();
}
async function editStockQty(id, cur) {
  const v = prompt('Yeni miktar (gram / ml):', cur);
  if (v === null) return;
  await api(`/api/stock/${id}`, { method: 'PUT', body: { miktar_g: Number(v) } });
  renderStock();
}
async function delStock(id) {
  await api(`/api/stock/${id}`, { method: 'DELETE' });
  renderStock();
}

// ============================================================================
// 6. ALIŞVERİŞ LİSTESİ
// ============================================================================
async function renderShopping() {
  const [sh, ings] = await Promise.all([api('/api/shopping'), loadIngredients()]);
  const ingOpts = ings.map(i => `<option value="${i.key}">${esc(i.ad)} (${i.fiyat_kg} TL/kg)</option>`).join('');
  const grouped = {};
  sh.kalemler.forEach(k => { (grouped[k.reyon_ad] = grouped[k.reyon_ad] || []).push(k); });
  const boughtCount = sh.kalemler.filter(x => x.alindi).length;

  $('#topbar-actions').innerHTML = `
    <button class="btn btn-sm ${S.marketMode ? 'btn-accent' : ''}" onclick="toggleMarketMode()">🛍️ ${S.marketMode ? 'Pazar Modu: AÇIK' : 'Pazar Modu'}</button>
    ${boughtCount ? `<button class="btn btn-primary btn-sm" onclick="checkoutShopping()">✓ Alınanları (${boughtCount}) Aktar</button>` : ''}
  `;

  $('#page-content').innerHTML = `
    <div class="${S.marketMode ? 'market-mode' : ''}">
    <div class="card mb">
      <div class="row between">
        <div class="row" style="flex:1">
          <select id="sh-key" class="select" style="max-width:280px">${ingOpts}</select>
          <input id="sh-g" type="number" class="input" style="width:120px" value="1000" placeholder="gram" />
          <button class="btn btn-primary" onclick="addShopItem()">+ Listeye Ekle</button>
        </div>
        <div>Açık Liste Tahmini: <strong style="font-size:1.15rem">${tl(sh.acik_toplam_tl)}</strong></div>
      </div>
    </div>

    <div class="grid g-2">
      ${Object.entries(grouped).map(([reyon, list]) => `
        <div class="card">
          <h3 class="mb">${esc(reyon)} (${list.length})</h3>
          ${list.map(k => `
            <div class="meal-item" style="margin-bottom:6px;${k.alindi ? 'opacity:.55' : ''}">
              <label class="row" style="cursor:pointer;flex:1">
                <input type="checkbox" ${k.alindi ? 'checked' : ''} onchange="toggleShop(${k.id}, this.checked)" />
                <div style="${k.alindi ? 'text-decoration:line-through' : ''}">
                  <strong>${esc(k.ad)}</strong> · <span class="mono">${fmtG(k.miktar_g)}</span>
                  <div class="small muted">${esc(k.kaynak)} · ~${tl(k.tahmini_tl)}</div>
                </div>
              </label>
              <button class="btn btn-sm btn-ghost" onclick="delShop(${k.id})">✕</button>
            </div>
          `).join('')}
        </div>
      `).join('') || '<div class="card muted">Alışveriş listesi boş. Menü Planlayıcı veya Davet sayfasından eksik malzemeleri tek tıkla aktarabilirsiniz.</div>'}
    </div>
    </div>
  `;
}

async function toggleMarketMode() {
  S.marketMode = !S.marketMode;
  if (S.marketMode && navigator.wakeLock) {
    try { S.wakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}
    toast('Pazar Modu açıldı: büyük dokunmatik liste + ekran açık kalır.');
  } else if (!S.marketMode && S.wakeLock) {
    S.wakeLock.release().catch(() => {}); S.wakeLock = null;
  }
  renderShopping();
}

async function addShopItem() {
  await api('/api/shopping', { method: 'POST', body: { malzeme_key: $('#sh-key').value, miktar_g: Number($('#sh-g').value) } });
  renderShopping();
}
async function toggleShop(id, alindi) {
  await api(`/api/shopping/${id}`, { method: 'PUT', body: { alindi } });
  renderShopping();
}
async function delShop(id) {
  await api(`/api/shopping/${id}`, { method: 'DELETE' });
  renderShopping();
}
async function checkoutShopping() {
  const tutar = prompt('Gerçekleşen toplam fiş tutarı (TL, boş bırakılırsa tahmini kullanılır):', '');
  const body = { stoga_ekle: true, harcamaya_ekle: true };
  if (tutar && Number(tutar) > 0) body.tutar = Number(tutar);
  const d = await api('/api/shopping/checkout', { method: 'POST', body });
  toast(`${d.aktarilan} kalem stoğa eklendi ve ${tl(d.tutar)} harcamaya işlendi!`);
  renderShopping();
}

// ============================================================================
// 7. BÜTÇE & YEREL FİYATLAR
// ============================================================================
async function renderBudget() {
  const ay = todayISO().slice(0, 7);
  const [ex, ings] = await Promise.all([api(`/api/expenses?ay=${ay}`), loadIngredients()]);
  const pct = ex.hedef ? Math.round(ex.toplam / ex.hedef * 100) : 0;

  $('#page-content').innerHTML = `
    <div class="grid g-3 mb">
      <div class="kpi"><div class="lbl">Aylık Hedef Bütçe</div><div class="val">${tl(ex.hedef)}</div>
        <div class="row mt"><input id="bg-target" type="number" class="input" value="${ex.hedef}" style="width:120px" /><button class="btn btn-sm" onclick="saveBudgetTarget()">Güncelle</button></div>
      </div>
      <div class="kpi"><div class="lbl">Bu Ay Harcanan (${ay})</div><div class="val">${tl(ex.toplam)}</div>
        <div class="bar-wrap mt"><div class="bar-fill ${pct > 95 ? 'danger' : (pct > 80 ? 'warn' : '')}" style="width:${Math.min(100, pct)}%"></div></div>
        <div class="sub">%${pct} kullanıldı</div>
      </div>
      <div class="kpi"><div class="lbl">Kalan Bütçe</div><div class="val" style="color:${ex.kalan < 0 ? 'var(--danger)' : 'var(--ok)'}">${tl(ex.kalan)}</div>
        <div class="sub">${Object.entries(ex.kategori_dagilim).map(([k, v]) => `${k}: ${tl(v)}`).join(' · ') || 'Harcama yok'}</div>
      </div>
    </div>

    <div class="grid g-2">
      <div class="card">
        <h3>➕ Harcama Kaydet</h3>
        <div class="grid g-2 mt">
          <div><label class="fld">Tutar (TL)</label><input id="ex-tl" type="number" class="input" placeholder="450" /></div>
          <div><label class="fld">Kategori</label>
            <select id="ex-kat" class="select"><option value="pazar">Pazar / Manav</option><option value="kasap">Kasap / Tavukçu</option><option value="balikci">Balıkçı</option><option value="market">Market</option><option value="sarkuteri">Süt &amp; Şarküteri</option><option value="firin">Fırın</option><option value="davet">Davet Harcaması</option></select>
          </div>
          <div><label class="fld">Tarih</label><input id="ex-dt" type="date" class="input" value="${todayISO()}" /></div>
          <div><label class="fld">Açıklama</label><input id="ex-acik" class="input" placeholder="Balıkesir pazarı..." /></div>
        </div>
        <button class="btn btn-primary mt" onclick="addExpense()">Harcamayı Kaydet</button>

        <h3 class="mt" style="border-top:1px solid var(--border);padding-top:14px">Harcama Geçmişi</h3>
        <table class="table">
          <thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th>Tutar</th><th></th></tr></thead>
          <tbody>
            ${ex.harcamalar.map(h => `
              <tr><td>${esc(h.tarih)}</td><td><span class="badge">${esc(h.kategori)}</span></td><td>${esc(h.aciklama)}</td><td class="mono"><strong>${tl(h.tutar)}</strong></td><td><button class="btn btn-sm btn-ghost" onclick="delExpense(${h.id})">✕</button></td></tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>🏷️ Yerel Piyasa Fiyatları (TL / kg)</h3>
          <input id="pr-search" class="input" style="width:190px" placeholder="Malzeme ara..." oninput="filterPrices()" />
        </div>
        <p class="small muted">Burada güncellediğiniz fiyatlar tüm tarif ve menü maliyetlerine anında yansır.</p>
        <div style="max-height:460px;overflow-y:auto">
          <table class="table" id="pr-table">
            <thead><tr><th>Malzeme</th><th>Fiyat (TL/kg)</th><th></th></tr></thead>
            <tbody>
              ${ings.filter(i => i.key !== 'su').map(i => `
                <tr data-name="${esc(i.ad.toLowerCase())}">
                  <td>${esc(i.ad)}</td>
                  <td><input type="number" class="input" style="width:90px;padding:4px 8px" id="pr-${i.key}" value="${i.fiyat_kg}" /></td>
                  <td><button class="btn btn-sm" onclick="savePrice('${i.key}')">Kaydet</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function saveBudgetTarget() {
  await api('/api/settings', { method: 'PUT', body: { aylik_butce: Number($('#bg-target').value) } });
  toast('Aylık bütçe hedefi güncellendi!');
  renderBudget();
}
async function addExpense() {
  await api('/api/expenses', { method: 'POST', body: { tutar: Number($('#ex-tl').value), kategori: $('#ex-kat').value, tarih: $('#ex-dt').value, aciklama: $('#ex-acik').value } });
  toast('Harcama kaydedildi!');
  renderBudget();
}
async function delExpense(id) { await api(`/api/expenses/${id}`, { method: 'DELETE' }); renderBudget(); }
function filterPrices() {
  const q = $('#pr-search').value.toLowerCase();
  $$('#pr-table tbody tr').forEach(tr => tr.classList.toggle('hidden', q && !tr.dataset.name.includes(q)));
}
async function savePrice(key) {
  await api(`/api/prices/${key}`, { method: 'PUT', body: { fiyat_kg: Number($(`#pr-${key}`).value) } });
  S.ingredients = null;
  toast('Yerel fiyat güncellendi!');
}

// ============================================================================
// 8. BESLENME & PİŞİRME BİLİMİ
// ============================================================================
async function renderNutrition(uid = null, tarih = null) {
  uid = uid || S.user.id;
  tarih = tarih || todayISO();
  const [d, ings, recs] = await Promise.all([
    api(`/api/nutrition/daily?user_id=${uid}&tarih=${tarih}`),
    loadIngredients(),
    api('/api/recipes'),
  ]);
  const users = S.meta.kullanicilar || [];
  const mainKeys = ['kcal', 'protein', 'yag', 'doymus', 'karb', 'seker', 'lif', 'sodyum'];
  const microKeys = ['kalsiyum', 'demir', 'magnezyum', 'cinko', 'potasyum', 'vitA', 'vitC', 'vitD', 'vitE', 'vitB1', 'vitB2', 'vitB6', 'vitB12', 'folat'];

  const renderBars = keys => keys.map(k => {
    const [ad, br] = S.meta.besin_bilgi[k];
    const v = d.alinan[k] || 0, h = d.hedefler[k] || 1, pct = Math.round(v / h * 100);
    const overBad = ['sodyum', 'seker', 'doymus', 'kcal'].includes(k);
    const cls = overBad && pct > 105 ? 'danger' : (pct > 95 && !overBad ? '' : (pct < 45 && !overBad ? 'warn' : ''));
    return `
      <div style="margin-bottom:8px">
        <div class="row between small"><span><strong>${esc(ad)}</strong></span><span class="mono">${v} / ${h} ${br} (${pct}%)</span></div>
        <div class="bar-wrap"><div class="bar-fill ${cls}" style="width:${Math.min(100, pct)}%"></div></div>
      </div>
    `;
  }).join('');

  $('#page-content').innerHTML = `
    <div class="card mb">
      <div class="row between">
        <div class="row">
          <select id="nu-uid" class="select" style="width:auto" onchange="renderNutrition(Number(this.value), $('#nu-dt').value)">
            ${users.map(u => `<option value="${u.id}" ${u.id === uid ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.ad)}</option>`).join('')}
          </select>
          <input id="nu-dt" type="date" class="input" style="width:auto" value="${tarih}" onchange="renderNutrition(Number($('#nu-uid').value), this.value)" />
        </div>
        <div class="small muted">BMR: <strong>${d.enerji.bmr}</strong> · TDEE: <strong>${d.enerji.tdee}</strong> · Hedef: <strong>${d.enerji.hedef_kcal} kcal</strong> · BKİ: <strong>${d.enerji.bki}</strong> (${esc(d.enerji.bki_durum)})</div>
      </div>
      ${(d.oneriler || []).length ? `<div class="mt">${d.oneriler.map(t => `<div class="small" style="color:var(--primary)">💡 ${esc(t)}</div>`).join('')}</div>` : ''}
    </div>

    <div class="grid g-2 mb">
      <div class="card"><h3>📊 Makro Besinler &amp; Sınırlar</h3>${renderBars(mainKeys)}</div>
      <div class="card"><h3>🧪 Vitamin &amp; Mineraller (14 Mikro Besin)</h3><div style="max-height:310px;overflow-y:auto;padding-right:6px">${renderBars(microKeys)}</div></div>
    </div>

    <div class="grid g-2 mb">
      <div class="card">
        <h3>➕ Tüketim Kaydı Ekle</h3>
        <div class="grid g-2 mt">
          <div><label class="fld">Tarif Seç</label><select id="nl-rec" class="select">${recs.tarifler.map(r => `<option value="${r.id}">${esc(r.ad)} (${r.kcal} kcal)</option>`).join('')}</select></div>
          <div><label class="fld">Porsiyon &amp; Öğün</label>
            <div class="row">
              <input id="nl-pors" type="number" step="0.25" value="1" class="input" style="width:80px" />
              <select id="nl-ogun" class="select" style="flex:1"><option value="kahvalti">Kahvaltı</option><option value="ogle">Öğle</option><option value="aksam" selected>Akşam</option><option value="ara">Ara Öğün</option></select>
            </div>
          </div>
        </div>
        <button class="btn btn-primary mt" onclick="logRecipeEat(${uid}, '${tarih}')">Tarifi Günlüğe Ekle</button>

        <h4 class="mt" style="border-top:1px solid var(--border);padding-top:12px">Bugünkü Kayıtlar (${d.kayitlar.length})</h4>
        ${d.kayitlar.map(lg => `
          <div class="meal-item" style="margin-bottom:6px">
            <div><span class="badge">${esc(lg.ogun)}</span> <strong>${esc(lg.ad)}</strong> (${lg.porsiyon} pors.) · <span class="mono">${Math.round(lg.besin?.kcal || 0)} kcal</span></div>
            <button class="btn btn-sm btn-ghost" onclick="delFoodLog(${lg.id}, ${uid}, '${tarih}')">✕</button>
          </div>
        `).join('') || '<div class="small muted">Henüz kayıt yok.</div>'}
      </div>

      <div class="card">
        <h3>🔬 Pişirme Yöntemi Besin Değişim Laboratuvarı</h3>
        <p class="small muted">Bir malzemeyi seçin; çiğ, buharda, haşlama, tencere, fırın, ızgara, sote ve kızartmada besin değerlerinin ve ağırlığının nasıl değiştiğini görün.</p>
        <div class="row mb">
          <select id="cmp-key" class="select" style="flex:1">${ings.filter(i => i.key !== 'su').map(i => `<option value="${i.key}" ${i.key === 'ispanak' ? 'selected' : ''}>${esc(i.ad)}</option>`).join('')}</select>
          <input id="cmp-g" type="number" class="input" style="width:90px" value="100" />
          <button class="btn btn-primary btn-sm" onclick="runCompare()">Karşılaştır</button>
        </div>
        <div id="cmp-out"></div>
      </div>
    </div>
  `;
  runCompare();
}

async function logRecipeEat(uid, tarih) {
  await api('/api/nutrition/log', { method: 'POST', body: { user_id: uid, tarih, recipe_id: $('#nl-rec').value, porsiyon: Number($('#nl-pors').value), ogun: $('#nl-ogun').value } });
  toast('Beslenme günlüğüne eklendi!');
  renderNutrition(uid, tarih);
}
async function delFoodLog(id, uid, tarih) { await api(`/api/nutrition/log/${id}`, { method: 'DELETE' }); renderNutrition(uid, tarih); }

async function runCompare() {
  const key = $('#cmp-key')?.value || 'ispanak';
  const g = Number($('#cmp-g')?.value || 100);
  const d = await api(`/api/nutrition/compare?key=${key}&gram=${g}`);
  $('#cmp-out').innerHTML = `
    <div style="max-height:300px;overflow-y:auto">
      <table class="table">
        <thead><tr><th>Yöntem</th><th>Pişmiş</th><th>kcal</th><th>Yağ</th><th>Vit C</th><th>Folat</th><th>Potasyum</th></tr></thead>
        <tbody>
          ${d.karsilastirma.map(r => `
            <tr>
              <td><strong>${esc(r.ad)}</strong></td>
              <td class="mono">${r.pismis_gram} g</td>
              <td class="mono">${r.besin.kcal}</td>
              <td class="mono">${r.besin.yag}g</td>
              <td class="mono">${r.besin.vitC} ${r.degisim.vitC ? `<span class="small muted">(${r.degisim.vitC}%)</span>` : ''}</td>
              <td class="mono">${r.besin.folat} ${r.degisim.folat ? `<span class="small muted">(${r.degisim.folat}%)</span>` : ''}</td>
              <td class="mono">${r.besin.potasyum}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================================
// 9. AİLE PROFİLLERİ & ROLLER
// ============================================================================
async function renderFamily() {
  const d = await api('/api/users');
  $('#topbar-actions').innerHTML = hasRole('yonetici') ? `
    <button class="btn btn-primary btn-sm" onclick="openUserModal(null)">+ Aile Bireyi Ekle</button>
    <button class="btn btn-sm" onclick="downloadBackup()">💾 Yedek İndir</button>
    <label class="btn btn-sm" style="margin:0;cursor:pointer">📂 Yedek Yükle<input type="file" accept=".json" class="hidden" onchange="uploadBackup(this)" /></label>
  ` : '';

  $('#page-content').innerHTML = `
    <div class="grid g-2">
      ${d.kullanicilar.map(u => {
        const p = u.profil || {};
        return `
          <div class="card">
            <div class="row between mb">
              <div class="row">
                <div class="user-avatar" style="width:44px;height:44px;margin:0;font-size:22px;background:${esc(u.renk || '#2f6b4f')}">${esc(u.avatar || '🧑')}</div>
                <div>
                  <h3 style="margin:0">${esc(u.ad)}</h3>
                  <div class="small muted">${p.yas || '?'} yaş · ${p.boy || '?'} cm · ${p.kilo || '?'} kg · BKİ ${u.enerji.bki}</div>
                </div>
              </div>
              <button class="btn btn-sm" onclick='openUserModal(${JSON.stringify(u).replace(/'/g, "&#39;")})'>Düzenle</button>
            </div>
            <div class="row mb">${(u.roller || []).map(r => `<span class="badge b-primary">${esc(r)}</span>`).join('')}</div>
            <div class="small mb">
              <strong>Hedef:</strong> ${u.enerji.hedef_kcal} kcal/gün (Protein ${u.hedefler.protein}g · Yağ ${u.hedefler.yag}g · Karb ${u.hedefler.karb}g · Sodyum ≤${u.hedefler.sodyum}mg)
            </div>
            <div class="row mb">
              ${(p.alerjiler || []).map(a => `<span class="badge b-danger">Alerji: ${esc(S.meta.alerjenler[a] || a)}</span>`).join('')}
              ${(p.saglik || []).map(s => `<span class="badge b-warn">${esc(S.meta.saglik_kosullari[s] || s)}</span>`).join('')}
              ${(p.sevmedikleri || []).length ? `<span class="badge">Sevmez: ${p.sevmedikleri.map(esc).join(', ')}</span>` : ''}
            </div>
            ${p.not ? `<div class="small muted mb">📝 ${esc(p.not)}</div>` : ''}
            <div class="row" style="border-top:1px solid var(--border);padding-top:10px">
              <input id="wk-${u.id}" type="number" step="0.1" class="input" style="width:95px" value="${p.kilo || 70}" />
              <button class="btn btn-sm" onclick="logWeight(${u.id})">Kilo Kaydet</button>
              <button class="btn btn-sm btn-ghost" onclick="renderNutrition(${u.id});navigate('nutrition')">Beslenme Raporu →</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openUserModal(u) {
  const p = u?.profil || {};
  const roller = new Set(u?.roller || ['yiyen']);
  const aler = new Set(p.alerjiler || []);
  const sag = new Set(p.saglik || []);
  openModal(u ? `Profil Düzenle — ${u.ad}` : 'Yeni Aile Bireyi Ekle', `
    <div class="grid g-3 mb">
      <div><label class="fld">Ad</label><input id="eu-ad" class="input" value="${esc(u?.ad || '')}" /></div>
      <div><label class="fld">Avatar (Emoji)</label><input id="eu-av" class="input" value="${esc(u?.avatar || '🧑')}" /></div>
      <div><label class="fld">Yeni PIN (boş=değişmez)</label><input id="eu-pin" type="password" class="input" placeholder="1234" /></div>
      <div><label class="fld">Yaş</label><input id="eu-yas" type="number" class="input" value="${p.yas || 30}" /></div>
      <div><label class="fld">Cinsiyet</label><select id="eu-cins" class="select"><option value="K" ${p.cinsiyet === 'K' ? 'selected' : ''}>Kadın</option><option value="E" ${p.cinsiyet !== 'K' ? 'selected' : ''}>Erkek</option></select></div>
      <div><label class="fld">Boy (cm) / Kilo (kg)</label><div class="row"><input id="eu-boy" type="number" class="input" value="${p.boy || 170}" style="flex:1" /><input id="eu-kilo" type="number" step="0.1" class="input" value="${p.kilo || 70}" style="flex:1" /></div></div>
      <div><label class="fld">Aktivite</label><select id="eu-act" class="select"><option value="hareketsiz" ${p.aktivite === 'hareketsiz' ? 'selected' : ''}>Hareketsiz</option><option value="az" ${p.aktivite === 'az' ? 'selected' : ''}>Az aktif</option><option value="orta" ${p.aktivite === 'orta' ? 'selected' : ''}>Orta aktif</option><option value="yuksek" ${p.aktivite === 'yuksek' ? 'selected' : ''}>Yüksek aktif</option></select></div>
      <div><label class="fld">Hedef</label><select id="eu-hed" class="select"><option value="koru" ${p.hedef === 'koru' ? 'selected' : ''}>Kiloyu Koru</option><option value="ver" ${p.hedef === 'ver' ? 'selected' : ''}>Kilo Ver</option><option value="al" ${p.hedef === 'al' ? 'selected' : ''}>Kilo Al</option></select></div>
      <div><label class="fld">Diyet</label><select id="eu-diy" class="select">${Object.entries(S.meta.diyetler).map(([k, v]) => `<option value="${k}" ${p.diyet === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    </div>
    <label class="fld">Roller</label>
    <div class="check-grid mb">${Object.entries(S.meta.roller).map(([k, v]) => `<label class="chip-check"><input type="checkbox" class="eu-rol" value="${k}" ${roller.has(k) ? 'checked' : ''} /> ${esc(v)}</label>`).join('')}</div>
    <label class="fld">Alerjenler</label>
    <div class="check-grid mb">${Object.entries(S.meta.alerjenler).map(([k, v]) => `<label class="chip-check"><input type="checkbox" class="eu-al" value="${k}" ${aler.has(k) ? 'checked' : ''} /> ${esc(v)}</label>`).join('')}</div>
    <label class="fld">Sağlık Durumları</label>
    <div class="check-grid mb">${Object.entries(S.meta.saglik_kosullari).map(([k, v]) => `<label class="chip-check"><input type="checkbox" class="eu-sg" value="${k}" ${sag.has(k) ? 'checked' : ''} /> ${esc(v)}</label>`).join('')}</div>
    <div class="mt"><label class="fld">Sevmediği Malzemeler (virgülle, ör. kereviz,bamya)</label><input id="eu-sev" class="input" value="${esc((p.sevmedikleri || []).join(','))}" /></div>
    <div class="mt"><label class="fld">Not</label><input id="eu-not" class="input" value="${esc(p.not || '')}" /></div>
    <div class="row mt"><button class="btn btn-primary" onclick="saveUser(${u ? u.id : 'null'})">Kaydet</button></div>
  `);
}

async function saveUser(uid) {
  const body = {
    ad: $('#eu-ad').value, avatar: $('#eu-av').value,
    roller: $$('.eu-rol:checked').map(c => c.value),
    profil: {
      yas: Number($('#eu-yas').value), cinsiyet: $('#eu-cins').value,
      boy: Number($('#eu-boy').value), kilo: Number($('#eu-kilo').value),
      aktivite: $('#eu-act').value, hedef: $('#eu-hed').value, diyet: $('#eu-diy').value,
      alerjiler: $$('.eu-al:checked').map(c => c.value),
      saglik: $$('.eu-sg:checked').map(c => c.value),
      sevmedikleri: $('#eu-sev').value.split(',').map(x => x.trim()).filter(Boolean),
      not: $('#eu-not').value,
    },
  };
  if ($('#eu-pin').value) body[uid ? 'yeni_pin' : 'pin'] = $('#eu-pin').value;
  if (uid) await api(`/api/users/${uid}`, { method: 'PUT', body });
  else await api('/api/users', { method: 'POST', body });
  toast('Profil kaydedildi!');
  closeModal();
  S.meta = await api('/api/meta');
  renderFamily();
}

async function logWeight(uid) {
  await api(`/api/users/${uid}/weight`, { method: 'POST', body: { kilo: Number($(`#wk-${uid}`).value) } });
  toast('Kilo kaydı güncellendi!');
  renderFamily();
}

async function downloadBackup() {
  const d = await api('/api/backup');
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sef-yedek-${todayISO()}.json`;
  a.click();
  toast('Yedek dosyası indirildi!');
}

async function uploadBackup(input) {
  const f = input.files?.[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    await api('/api/restore', { method: 'POST', body: data });
    toast('Yedek başarıyla yüklendi! Yenileniyor...');
    boot();
  } catch (e) {
    toast('Geçersiz yedek dosyası');
  }
}

boot();
