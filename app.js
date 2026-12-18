// ŞEF — Ana Arayüz Çekirdeği, Giriş, Özet, Tarifler, Menü & Davet
const S = {
  meta: null,
  user: null,
  page: 'dashboard',
  selectedLoginId: null,
  ingredients: null,
  planStart: new Date().toISOString().slice(0, 10),
  planDays: 7,
  lastSuggestedPlan: null,
  lastSuggestedEvent: null,
  activeEventId: null,
  offlineMode: localStorage.getItem('sef_force_offline') === '1',
  deferredInstall: null,
  marketMode: false,
  wakeLock: null,
};

// PWA Service Worker & Yükleme İstemi
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  S.deferredInstall = e;
  $('#install-pwa-btn')?.classList.remove('hidden');
});
async function triggerInstallPWA() {
  if (!S.deferredInstall) return;
  S.deferredInstall.prompt();
  await S.deferredInstall.userChoice;
  S.deferredInstall = null;
  $('#install-pwa-btn')?.classList.add('hidden');
}

function updateModeBadge() {
  const b = $('#mode-badge');
  if (!b) return;
  if (S.offlineMode) {
    b.textContent = '📴 Cihaz İçi (Offline)';
    b.className = 'badge b-warn';
  } else {
    b.textContent = '💻 Sunucu';
    b.className = 'badge b-primary';
  }
}
function toggleOfflineMode() {
  S.offlineMode = !S.offlineMode;
  localStorage.setItem('sef_force_offline', S.offlineMode ? '1' : '0');
  S.ingredients = null;
  updateModeBadge();
  toast(S.offlineMode ? 'Cihaz İçi (Offline) moda geçildi — internet/PC gerekmez.' : 'Sunucu moduna geçildi.');
  boot();
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const tl = v => `${Number(v || 0).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ₺`;
const fmtG = g => g >= 1000 ? `${(g / 1000).toFixed(2).replace(/\.?0+$/, '')} kg` : `${Math.round(g)} g`;
const todayISO = () => new Date().toISOString().slice(0, 10);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 3200);
}

async function api(url, opts = {}) {
  const runOffline = async () => {
    try {
      return await window.SEF_OFFLINE.handle(url, opts);
    } catch (e) {
      toast(e.message || 'Offline işlem hatası');
      throw e;
    }
  };
  if (S.offlineMode && window.SEF_OFFLINE) return runOffline();
  const cfg = { headers: { 'Content-Type': 'application/json' }, ...opts };
  if (cfg.body && typeof cfg.body !== 'string') cfg.body = JSON.stringify(cfg.body);
  let res;
  try {
    res = await fetch(url, cfg);
  } catch (_) {
    // Sunucuya ulaşılamadı (ör. telefon ev dışında / uçak modunda) -> otomatik cihaz içi offline motor!
    if (window.SEF_OFFLINE) {
      if (!S.offlineMode) {
        S.offlineMode = true;
        updateModeBadge();
        toast('Sunucuya ulaşılamadı — otomatik olarak Cihaz İçi (Offline) moda geçildi.');
      }
      return runOffline();
    }
    toast('Sunucuya bağlanılamadı');
    throw new Error('Bağlantı hatası');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data.hata || `Hata (${res.status})`;
    toast(err);
    throw new Error(err);
  }
  return data;
}

function hasRole(...roles) {
  const r = S.user?.roller || [];
  return r.includes('yonetici') || roles.some(x => r.includes(x));
}

function openModal(title, html) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
  $('#modal-bg').classList.remove('hidden');
}
function closeModal() {
  $('#modal-bg').classList.add('hidden');
}
$('#modal-close').onclick = closeModal;
$('#modal-bg').onclick = e => { if (e.target.id === 'modal-bg') closeModal(); };

async function loadIngredients() {
  if (!S.ingredients) {
    const d = await api('/api/ingredients');
    S.ingredients = d.malzemeler;
  }
  return S.ingredients;
}

// ============================================================================
// INIT & AUTH
// ============================================================================
async function boot() {
  S.meta = await api('/api/meta');
  $('#login-family-name').textContent = S.meta.aile_adi;
  $('#side-city').textContent = `${S.meta.sehir} Mutfağı`;
  if (S.meta.mevcut_kullanici) {
    S.user = S.meta.mevcut_kullanici;
    enterApp();
  } else {
    showLogin();
  }
}

function showLogin() {
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
  const users = S.meta.kullanicilar || [];
  if (!S.selectedLoginId && users.length) S.selectedLoginId = users[0].id;
  $('#login-users').innerHTML = users.map(u => `
    <button class="user-pick ${u.id === S.selectedLoginId ? 'active' : ''}" data-uid="${u.id}">
      <div class="user-avatar" style="background:${esc(u.renk || '#2f6b4f')}">${esc(u.avatar || '🧑')}</div>
      <div style="font-weight:700">${esc(u.ad)}</div>
      <div class="small muted">${(u.roller || []).map(r => r.toUpperCase()).slice(0, 2).join(' · ')}</div>
    </button>
  `).join('');
  $$('.user-pick').forEach(b => b.onclick = () => {
    S.selectedLoginId = Number(b.dataset.uid);
    $$('.user-pick').forEach(x => x.classList.toggle('active', Number(x.dataset.uid) === S.selectedLoginId));
  });
}

$('#login-btn').onclick = async () => {
  $('#login-err').textContent = '';
  try {
    const d = await api('/api/auth/login', {
      method: 'POST',
      body: { user_id: S.selectedLoginId, pin: $('#login-pin').value },
    });
    S.user = d.kullanici;
    enterApp();
  } catch (e) {
    $('#login-err').textContent = e.message;
  }
};
$('#login-pin').onkeydown = e => { if (e.key === 'Enter') $('#login-btn').click(); };

$('#logout-btn').onclick = async () => {
  await api('/api/auth/logout', { method: 'POST' });
  S.user = null;
  S.meta = await api('/api/meta');
  showLogin();
};

function enterApp() {
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  $('#bottom-nav').classList.remove('hidden');
  updateModeBadge();
  $('#side-av').textContent = S.user.avatar || '🧑';
  $('#side-av').style.background = S.user.renk || '#2f6b4f';
  $('#side-name').textContent = S.user.ad;
  $('#side-role').textContent = (S.user.roller || []).join(', ');
  navigate(S.page || 'dashboard');
}

$$('#nav-list .nav-btn').forEach(b => b.onclick = () => navigate(b.dataset.page));
$$('#bottom-nav .bnav-btn[data-page]').forEach(b => b.onclick = () => navigate(b.dataset.page));
$('#bnav-more').onclick = () => $('#more-drawer').classList.remove('hidden');
$('#more-drawer').onclick = e => { if (e.target.id === 'more-drawer') closeDrawer(); };
function closeDrawer() { $('#more-drawer').classList.add('hidden'); }
function drawerGo(p) { closeDrawer(); navigate(p); }

async function openMobileInstallModal() {
  let net = { url: location.origin, ip: location.hostname, port: location.port || 8765 };
  if (!S.offlineMode) {
    try { net = await api('/api/network-info'); } catch (_) {}
  }
  openModal('📱 Android Telefona Kurulum (Offline PWA)', `
    <div class="card mb" style="background:var(--primary-soft);border-color:#bddac9">
      <h3 style="margin-top:0">1. Aynı Wi-Fi'dan Android Chrome ile açın</h3>
      <div class="row mt">
        <input id="lan-url-inp" class="input mono" readonly value="${esc(net.url)}" style="flex:1;font-weight:700" />
        <button class="btn btn-primary btn-sm" onclick="navigator.clipboard?.writeText($('#lan-url-inp').value);toast('Adres kopyalandı!')">Kopyala</button>
      </div>
      <div class="small muted mt">Not: Windows Güvenlik Duvarı sorarsa <strong>Özel Ağlara İzin Ver</strong> seçeneğini onaylayın.</div>
    </div>
    <div class="card mb">
      <h3>2. Uygulama Olarak Yükleyin (PWA)</h3>
      <ol style="padding-left:18px;margin:6px 0">
        <li>Android Chrome'da yukarıdaki adresi açın.</li>
        <li>Sağ üstteki <strong>⋮ (Menü) → "Ana ekrana ekle" / "Uygulamayı yükle"</strong> seçeneğine dokunun.</li>
        <li>ŞEF ana ekranınıza kendi simgesiyle tam ekran uygulama olarak kurulur.</li>
      </ol>
    </div>
    <div class="card">
      <h3>3. Bilgisayar Kapalıyken &amp; İnternetsiz (Offline) Kullanım</h3>
      <p class="small">İlk açılışta <strong>167 tarif ve 185 malzeme</strong> telefonunuza otomatik önbelleğe alınır. Ev dışındayken (pazar/market) veya bilgisayar kapalıyken ŞEF otomatik olarak <strong>📴 Cihaz İçi (Offline)</strong> modda kesintisiz çalışır.</p>
      <p class="small muted">Masaüstü ile telefon arasında veri taşımak isterseniz <strong>Aile &amp; Roller → Yedek İndir / Yedek Yükle</strong> düğmelerini kullanabilirsiniz.</p>
    </div>
  `);
}

const PAGE_TITLES = {
  dashboard: ['Özet & Bugün', 'Ailenin günlük mutfak, stok, bütçe ve beslenme özeti'],
  recipes: ['Tarif Kütüphanesi', 'Balıkesir, Marmara, Ege, Türkiye ve Dünya mutfağı'],
  plan: ['Menü Planlayıcı', 'Günlük, gecelik ve haftalık akıllı menü planlama'],
  events: ['Davet & Misafir Planlayıcı', 'Misafir profilleri, davet menüsü ve geriye dönük hazırlık çizelgesi'],
  stock: ['Stok & Kiler Yönetimi', 'Evdeki malzemeler, SKT takibi ve israf önleme'],
  shopping: ['Alışveriş Listesi', 'Reyon gruplu ihtiyaç listesi ve tek tıkla stoğa aktarım'],
  budget: ['Bütçe & Yerel Fiyatlar', 'Aylık mutfak bütçesi, harcamalar ve Balıkesir piyasa fiyatları'],
  nutrition: ['Beslenme & Pişirme Bilimi', '22 besin değeri takibi ve pişirme yöntemlerinin besinlere etkisi'],
  family: ['Aile Profilleri & Roller', '5+ aile bireyi, sağlık durumları, hedefler, roller ve yedekleme'],
};

function navigate(page) {
  S.page = page;
  $$('#nav-list .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $$('#bottom-nav .bnav-btn[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  if (page !== 'shopping' && S.wakeLock) { S.wakeLock.release().catch(() => {}); S.wakeLock = null; }
  const [t, sub] = PAGE_TITLES[page] || [page, ''];
  $('#page-title').textContent = t;
  $('#page-sub').textContent = sub;
  $('#topbar-actions').innerHTML = '';
  const map = {
    dashboard: renderDashboard,
    recipes: renderRecipes,
    plan: renderPlan,
    events: renderEvents,
    stock: renderStock,
    shopping: renderShopping,
    budget: renderBudget,
    nutrition: renderNutrition,
    family: renderFamily,
  };
  if (map[page]) map[page]();
}

// ============================================================================
// 1. DASHBOARD
// ============================================================================
async function renderDashboard() {
  const el = $('#page-content');
  el.innerHTML = '<div class="muted">Yükleniyor...</div>';
  const d = await api('/api/dashboard');
  const b = d.butce;
  const nut = d.gunluk_beslenme || {};
  const kcalPct = Math.min(130, nut.yuzde?.kcal || 0);
  const bCls = b.yuzde > 95 ? 'danger' : (b.yuzde > 80 ? 'warn' : '');

  $('#topbar-actions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="navigate('plan')">✨ Akıllı Menü Oluştur</button>
    <button class="btn btn-accent btn-sm" onclick="navigate('events')">🎉 Yeni Davet Planla</button>
  `;

  el.innerHTML = `
    <div class="grid g-4 mb">
      <div class="kpi">
        <div class="lbl">Aylık Bütçe (${esc(b.ay)})</div>
        <div class="val">${tl(b.harcanan)}</div>
        <div class="bar-wrap mt" style="margin-top:8px"><div class="bar-fill ${bCls}" style="width:${Math.min(100, b.yuzde)}%"></div></div>
        <div class="sub">Hedef: ${tl(b.hedef)} · Kalan: <strong>${tl(b.kalan)}</strong></div>
      </div>
      <div class="kpi">
        <div class="lbl">Benim Günlük Kalorim (${esc(S.user.ad)})</div>
        <div class="val">${Math.round(nut.alinan?.kcal || 0)} <span class="small muted">/ ${nut.hedefler?.kcal || 2000} kcal</span></div>
        <div class="bar-wrap" style="margin-top:8px"><div class="bar-fill ${kcalPct > 110 ? 'danger' : ''}" style="width:${Math.min(100, kcalPct)}%"></div></div>
        <div class="sub">Protein: ${nut.alinan?.protein || 0}/${nut.hedefler?.protein || 0} g · Lif: ${nut.alinan?.lif || 0} g</div>
      </div>
      <div class="kpi">
        <div class="lbl">Açık Alışveriş Listesi</div>
        <div class="val">${d.alisveris_ozet.adet} kalem</div>
        <div class="sub">Tahmini tutar: <strong>${tl(d.alisveris_ozet.tahmini_tl)}</strong></div>
      </div>
      <div class="kpi">
        <div class="lbl">Tarif &amp; Kiler Veritabanı</div>
        <div class="val">${d.istatistik.tarif_sayisi} tarif</div>
        <div class="sub">${d.istatistik.malzeme_sayisi} malzeme · Kilerde ${d.istatistik.stok_kalem} kalem</div>
      </div>
    </div>

    <div class="grid g-2">
      <div class="card">
        <div class="card-head">
          <h3>🍽️ Bugünün Menüsü (${esc(d.tarih)})</h3>
          <button class="btn btn-sm" onclick="navigate('plan')">Planlayıcıya Git</button>
        </div>
        ${d.bugun_plan.length ? d.bugun_plan.map(it => `
          <div class="meal-item mb" style="margin-bottom:8px">
            <div>
              <span class="badge b-primary">${esc(S.meta.ogunler[it.ogun] || it.ogun)}</span>
              <strong style="margin-left:6px;cursor:pointer" onclick="openRecipeModal('${it.recipe_id}', ${it.porsiyon})">${esc(it.tarif_ad || it.recipe_id)}</strong>
              <div class="small muted">${it.porsiyon} porsiyon · ~${it.kcal_pp || 0} kcal/pors. · ${tl(it.maliyet)}</div>
            </div>
            <div class="row">
              ${it.durum === 'pisti'
                ? '<span class="badge b-ok">✓ Pişirildi</span>'
                : `<button class="btn btn-sm btn-primary" onclick="markCooked(${it.id})">Pişirildi</button>`}
            </div>
          </div>
        `).join('') : `<p class="muted">Bugün için planlanmış yemek yok. <a href="#" onclick="navigate('plan');return false">Menü Planlayıcı</a>'dan tek tıkla oluşturabilirsiniz.</p>`}
      </div>

      <div class="card">
        <div class="card-head">
          <h3>⚠️ SKT Yaklaşanlar &amp; İsraf Önleme</h3>
          <button class="btn btn-sm" onclick="navigate('stock')">Kileri Aç</button>
        </div>
        ${d.skt_uyari.yaklasan.length ? `
          <div class="row mb">${d.skt_uyari.yaklasan.map(x => `<span class="badge b-danger">${esc(x.ad)} (${fmtG(x.miktar_g)} · ${esc(x.skt)})</span>`).join('')}</div>
          <div class="small muted mb">Bu malzemeleri kurtaracak önerilen tarifler:</div>
          ${d.skt_uyari.oneriler.slice(0, 4).map(r => `
            <div class="meal-item" style="margin-bottom:6px;cursor:pointer" onclick="openRecipeModal('${r.id}')">
              <div><strong>${esc(r.ad)}</strong><div class="small muted">Kullanır: ${r.kurtarilan.map(esc).join(', ')}</div></div>
              <span class="badge b-ok">${Math.round(r.stok_orani * 100)}% stokta</span>
            </div>
          `).join('')}
        ` : '<p class="muted">Yakın tarihli SKT uyarısı yok, kiler sağlıklı görünüyor.</p>'}
        ${d.dusuk_stok.length ? `
          <div class="mt">
            <div class="small" style="font-weight:700;margin-bottom:6px">📉 Minimum Eşiğin Altındaki Ürünler:</div>
            <div class="row">${d.dusuk_stok.map(x => `<span class="badge b-warn">${esc(x.ad)} (${fmtG(x.stok_g)} / ${fmtG(x.min_g)})</span>`).join('')}</div>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-head">
          <h3>🌿 Balıkesir &amp; Ege Mevsim Rehberi — ${esc(d.mevsim.ay_ad)}</h3>
        </div>
        <p class="small muted">${esc(d.mevsim.not)}</p>
        <div class="small" style="margin-top:8px"><strong>Sebzeler:</strong> ${d.mevsim.sebze.slice(0, 12).map(x => esc(x.ad)).join(', ')}</div>
        <div class="small" style="margin-top:6px"><strong>Meyveler:</strong> ${d.mevsim.meyve.slice(0, 10).map(x => esc(x.ad)).join(', ')}</div>
        <div class="small" style="margin-top:6px"><strong>Balıklar:</strong> ${d.mevsim.balik.slice(0, 10).map(x => esc(x.ad)).join(', ') || 'Kültür levrek, çipura'}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>🎉 Yaklaşan Davetler</h3>
          <button class="btn btn-sm" onclick="navigate('events')">Tüm Davetler</button>
        </div>
        ${d.yaklasan_davetler.length ? d.yaklasan_davetler.map(ev => `
          <div class="meal-item" style="margin-bottom:8px;cursor:pointer" onclick="S.activeEventId=${ev.id};navigate('events')">
            <div><strong>${esc(ev.ad)}</strong><div class="small muted">${esc(ev.tarih)} ${esc(ev.saat)} · ${ev.yetiskin} yetişkin, ${ev.cocuk} çocuk</div></div>
            <span class="badge b-accent">${esc(ev.durum)}</span>
          </div>
        `).join('') : '<p class="muted">Planlı davet yok. Yeni davet ekleyerek misafirlerin alerjen ve sağlık durumlarına göre menü hazırlayabilirsiniz.</p>'}
        ${(nut.oneriler || []).length ? `
          <div class="mt" style="border-top:1px solid var(--border);padding-top:10px">
            <div class="small" style="font-weight:700;margin-bottom:4px">💡 Kişisel Beslenme Yönlendirmesi:</div>
            ${nut.oneriler.map(t => `<div class="small muted">• ${esc(t)}</div>`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

async function markCooked(planId) {
  await api(`/api/plan/item/${planId}`, { method: 'PUT', body: { durum: 'pisti', stok_dus: true, gunluge_ekle: true } });
  toast('Yemek pişirildi! Malzemeler stoktan düşüldü ve aile bireylerinin beslenme günlüğüne eklendi.');
  navigate(S.page);
}

// ============================================================================
// 2. TARİF KÜTÜPHANESİ
// ============================================================================
async function renderRecipes() {
  $('#topbar-actions').innerHTML = hasRole('pisiren')
    ? `<button class="btn btn-primary btn-sm" onclick="openNewRecipeModal()">+ Özel Tarif Ekle</button>`
    : '';
  const el = $('#page-content');
  const cats = Object.entries(S.meta.kategoriler).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  el.innerHTML = `
    <div class="card mb">
      <div class="grid g-4">
        <div><label class="fld">Ara (yemek, malzeme, bölge)</label><input id="rf-q" class="input" placeholder="ör. keşkek, sardalya, enginar, ıspanak..." /></div>
        <div><label class="fld">Kategori</label><select id="rf-cat" class="select"><option value="">Tümü</option>${cats}</select></div>
        <div><label class="fld">Bölge / Mutfak</label>
          <select id="rf-bolge" class="select">
            <option value="">Tümü</option>
            <option value="balıkesir">Balıkesir Yöresel</option>
            <option value="marmara">Marmara</option>
            <option value="ege">Ege</option>
            <option value="türkiye">Türkiye Geneli</option>
            <option value="dünya">Dünya Mutfağı</option>
          </select>
        </div>
        <div><label class="fld">Sıralama</label>
          <select id="rf-sort" class="select">
            <option value="ad">Ada göre (A-Z)</option>
            <option value="stok">Eldeki stoka en uyumlu</option>
            <option value="ucuz">En ekonomik (TL/pors.)</option>
            <option value="hizli">En hızlı (süre)</option>
            <option value="kalori">En düşük kalori</option>
            <option value="puan">Aile puanına göre</option>
          </select>
        </div>
      </div>
      <div class="row mt">
        <select id="rf-diyet" class="select" style="width:auto">
          <option value="">Diyet: Tümü</option>
          <option value="vejetaryen">Vejetaryen</option>
          <option value="vegan">Vegan</option>
          <option value="glutensiz">Glutensiz</option>
          <option value="laktozsuz">Laktozsuz</option>
        </select>
        <label class="chip-check"><input type="checkbox" id="rf-aile" /> Yalnızca aileye tam uygun (alerjensiz)</label>
        <label class="chip-check"><input type="checkbox" id="rf-fav" /> Yalnızca favorilerim</label>
        <span id="rf-count" class="small muted" style="margin-left:auto"></span>
      </div>
    </div>
    <div id="recipe-list" class="recipe-grid"></div>
  `;

  const load = async () => {
    const p = new URLSearchParams();
    if ($('#rf-q').value.trim()) p.set('q', $('#rf-q').value.trim());
    if ($('#rf-cat').value) p.set('kategori', $('#rf-cat').value);
    if ($('#rf-bolge').value) p.set('bolge', $('#rf-bolge').value);
    if ($('#rf-sort').value) p.set('sirala', $('#rf-sort').value);
    if ($('#rf-diyet').value) p.set('diyet', $('#rf-diyet').value);
    if ($('#rf-aile').checked) p.set('aile_uygun', '1');
    if ($('#rf-fav').checked) p.set('favori', '1');
    const d = await api('/api/recipes?' + p.toString());
    $('#rf-count').textContent = `${d.toplam} tarif listeleniyor`;
    $('#recipe-list').innerHTML = d.tarifler.map(r => `
      <div class="recipe-card" onclick="openRecipeModal('${r.id}')">
        <div class="row between">
          <span class="badge b-primary">${esc(S.meta.kategoriler[r.kategori] || r.kategori)}</span>
          <span class="small muted">${esc(r.bolge)} ${r.favori ? '❤️' : ''}</span>
        </div>
        <h3 style="margin:2px 0">${esc(r.ad)}</h3>
        <div class="recipe-meta">
          <span>🔥 ${r.kcal} kcal</span>
          <span>🥩 ${r.protein}g P</span>
          <span>⏱️ ${r.sure_dk} dk</span>
          <span>💰 ${tl(r.maliyet_pp)}/pors.</span>
        </div>
        <div class="row" style="margin-top:auto">
          <span class="badge ${r.stok_orani >= 0.7 ? 'b-ok' : (r.stok_orani >= 0.4 ? 'b-warn' : '')}">🧺 %${Math.round(r.stok_orani * 100)} stokta</span>
          ${r.profil.vejetaryen ? '<span class="badge b-ok">Vejetaryen</span>' : ''}
          ${r.profil.glutensiz ? '<span class="badge">Glutensiz</span>' : ''}
          ${r.puan ? `<span class="badge b-warn">★ ${r.puan}</span>` : ''}
        </div>
      </div>
    `).join('') || '<div class="muted">Filtrelere uygun tarif bulunamadı.</div>';
  };

  ['#rf-q', '#rf-cat', '#rf-bolge', '#rf-sort', '#rf-diyet', '#rf-aile', '#rf-fav'].forEach(id => {
    $(id).addEventListener(id === '#rf-q' ? 'input' : 'change', load);
  });
  load();
}

async function openRecipeModal(rid, initServ = null, initTuz = 1.0) {
  const q = new URLSearchParams();
  if (initServ) q.set('porsiyon', initServ);
  if (initTuz !== 1.0) q.set('tuz', initTuz);
  const d = await api(`/api/recipes/${rid}?${q.toString()}`);
  const r = d.tarif, h = d.hesap, p = h.porsiyon_besin, pr = h.porsiyon_besin_cig, deg = h.degisim_yuzde;

  const nutRows = S.meta.besin_sirasi.map(k => {
    const [ad, birim] = S.meta.besin_bilgi[k];
    const ch = deg[k];
    const chTxt = ch === undefined || ch === 0 ? '—' : `<span class="badge ${ch < -20 ? 'b-warn' : (ch < 0 ? '' : 'b-ok')}">${ch > 0 ? '+' : ''}${ch}%</span>`;
    return `<tr><td>${esc(ad)}</td><td class="mono">${pr[k]} ${birim}</td><td class="mono"><strong>${p[k]} ${birim}</strong></td><td>${chTxt}</td></tr>`;
  }).join('');

  const famRows = d.aile_uygunluk.kisiler.map(k => `
    <div class="meal-item" style="margin-bottom:6px">
      <div><strong>${esc(k.ad)}</strong>
        ${k.uyarilar.length ? `<div class="small" style="color:var(--danger)">⚠️ ${k.uyarilar.map(esc).join(' · ')}</div>` : ''}
        ${k.artilar.length ? `<div class="small" style="color:var(--ok)">✓ ${k.artilar.map(esc).join(' · ')}</div>` : ''}
      </div>
      <span class="badge ${k.uygun ? (k.ceza > 2 ? 'b-warn' : 'b-ok') : 'b-danger'}">${k.uygun ? (k.ceza > 2 ? 'Dikkat' : 'Uygun') : 'Uygun Değil'}</span>
    </div>
  `).join('');

  openModal(`${r.ad} — ${r.bolge}`, `
    <div class="row between mb">
      <div class="row">
        <span class="badge b-primary">${esc(S.meta.kategoriler[r.kategori] || r.kategori)}</span>
        <span class="badge">⏱️ Hazırlık ${r.hazirlik_dk} dk + Pişirme ${r.pisirme_dk} dk</span>
        <span class="badge b-accent">💰 Toplam ${tl(h.maliyet)} (${tl(h.porsiyon_maliyet)}/pors.)</span>
        <span class="badge b-ok">🧺 %${Math.round(d.stok_uyumu.oran * 100)} stokta</span>
      </div>
      <div class="row">
        <button class="btn btn-sm" onclick="toggleFav('${r.id}')">${d.favori ? '❤️ Favori' : '🤍 Favorile'}</button>
        <button class="btn btn-sm btn-primary" onclick="quickAddPlan('${r.id}', ${h.porsiyon})">+ Menüye Ekle</button>
        <button class="btn btn-sm btn-accent" onclick="quickLogFood('${r.id}')">+ Yedim (Günlüğe)</button>
      </div>
    </div>

    <div class="card mb" style="background:var(--surface-2)">
      <div class="row between">
        <div class="row">
          <label class="small"><strong>Porsiyon:</strong></label>
          <input id="rm-serv" type="number" min="1" max="50" step="0.5" value="${h.porsiyon}" class="input" style="width:76px" />
          <label class="small" style="margin-left:8px"><strong>Tuz oranı:</strong></label>
          <select id="rm-tuz" class="select" style="width:auto">
            <option value="1" ${initTuz === 1 ? 'selected' : ''}>Normal (%100)</option>
            <option value="0.5" ${initTuz === 0.5 ? 'selected' : ''}>Az tuzlu (%50 - Tansiyon)</option>
            <option value="0" ${initTuz === 0 ? 'selected' : ''}>Tuzsuz (%0)</option>
          </select>
          <button class="btn btn-sm" onclick="openRecipeModal('${r.id}', Number($('#rm-serv').value), Number($('#rm-tuz').value))">Yeniden Hesapla</button>
        </div>
        <div class="small muted">Pişmiş ağırlık: <strong>${h.pismis_agirlik} g</strong> (~${h.porsiyon_gram} g/pors.)</div>
      </div>
    </div>

    <div class="grid g-2 mb">
      <div>
        <h3>Malzemeler (${h.porsiyon} porsiyon)</h3>
        <table class="table">
          <thead><tr><th>Malzeme</th><th>Miktar</th><th>Maliyet</th></tr></thead>
          <tbody>
            ${h.malzemeler.map(m => `<tr><td>${esc(m.ad)} ${m.not ? `<div class="small muted">${esc(m.not)}</div>` : ''}</td><td class="mono">${esc(m.miktar_metin)}</td><td class="mono">${tl(m.maliyet)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div>
        <h3>Yapılışı</h3>
        <ol style="padding-left:18px;margin-top:6px">
          ${r.adimlar.map(a => `<li style="margin-bottom:6px">${esc(a)}</li>`).join('')}
        </ol>
        ${r.ipucu ? `<div class="card mt" style="background:var(--primary-soft);border-color:#bddac9"><strong>💡 Şefin İpucu:</strong> ${esc(r.ipucu)}</div>` : ''}
        <div class="small muted mt">
          <strong>Pişirme Yöntemi (${esc(d.yontem_bilgi.ad || r.yontem)}):</strong> ${esc(d.yontem_bilgi.aciklama || '')}<br/>
          ${r.saklama ? `<strong>Saklama:</strong> ${esc(r.saklama)} · ` : ''}<strong>Önceden hazırlık:</strong> ${r.onceden_saat || 0} saat önce yapılabilir.
        </div>
      </div>
    </div>

    <div class="grid g-2">
      <div>
        <h3>🧬 Çiğ vs Pişmiş Besin Değerleri (1 Porsiyon)</h3>
        <div style="max-height:280px;overflow-y:auto;border:1px solid var(--border);border-radius:8px">
          <table class="table">
            <thead><tr><th>Besin</th><th>Çiğ</th><th>Pişmiş</th><th>Değişim</th></tr></thead>
            <tbody>${nutRows}</tbody>
          </table>
        </div>
      </div>
      <div>
        <h3>👨‍👩‍👧‍👦 Aile Bireyleri Sağlık &amp; Alerjen Uyumu</h3>
        ${famRows}
        <div class="card mt" style="background:var(--surface-2)">
          <div class="row">
            <select id="rm-rate" class="select" style="width:auto"><option value="5">★★★★★ (5)</option><option value="4">★★★★ (4)</option><option value="3">★★★ (3)</option><option value="2">★★ (2)</option><option value="1">★ (1)</option></select>
            <input id="rm-comment" class="input" style="flex:1" placeholder="Aile notu / yorum..." />
            <button class="btn btn-sm btn-primary" onclick="rateRecipe('${r.id}')">Puanla</button>
          </div>
          ${d.degerlendirmeler.map(x => `<div class="small mt">${esc(x.avatar || '')} <strong>${esc(x.user_ad)}</strong> (★${x.puan}): ${esc(x.yorum)}</div>`).join('')}
        </div>
      </div>
    </div>
  `);
}

async function toggleFav(rid) {
  const d = await api(`/api/recipes/${rid}/favorite`, { method: 'POST' });
  toast(d.favori ? 'Favorilere eklendi ❤️' : 'Favorilerden çıkarıldı');
  openRecipeModal(rid);
}
async function rateRecipe(rid) {
  await api(`/api/recipes/${rid}/rate`, { method: 'POST', body: { puan: Number($('#rm-rate').value), yorum: $('#rm-comment').value } });
  toast('Değerlendirmeniz kaydedildi!');
  openRecipeModal(rid);
}
async function quickAddPlan(rid, pors) {
  await api('/api/plan/item', { method: 'POST', body: { tarih: todayISO(), ogun: 'aksam', recipe_id: rid, porsiyon: pors } });
  toast('Bugünün akşam menüsüne eklendi!');
}
async function quickLogFood(rid) {
  await api('/api/nutrition/log', { method: 'POST', body: { recipe_id: rid, porsiyon: 1, ogun: 'aksam', tarih: todayISO() } });
  toast('1 porsiyon günlük beslenme kaydınıza eklendi!');
}

async function openNewRecipeModal() {
  const ings = await loadIngredients();
  const ingOpts = ings.map(i => `<option value="${i.key}">${esc(i.ad)} (${i.fiyat_kg} TL/kg)</option>`).join('');
  const catOpts = Object.entries(S.meta.kategoriler).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  const methOpts = Object.entries(S.meta.yontemler).map(([k, v]) => `<option value="${k}">${esc(v.ad)}</option>`).join('');
  openModal('Yeni Özel Aile Tarifi Ekle', `
    <div class="grid g-3 mb">
      <div><label class="fld">Tarif Adı</label><input id="nr-ad" class="input" placeholder="ör. Anneannemin Böreği" /></div>
      <div><label class="fld">Kategori</label><select id="nr-kat" class="select">${catOpts}</select></div>
      <div><label class="fld">Pişirme Yöntemi</label><select id="nr-yontem" class="select">${methOpts}</select></div>
      <div><label class="fld">Bölge</label><input id="nr-bolge" class="input" value="Balıkesir - Aile Tarifi" /></div>
      <div><label class="fld">Porsiyon</label><input id="nr-pors" type="number" class="input" value="5" /></div>
      <div><label class="fld">Süre (Hazırlık + Pişirme dk)</label><input id="nr-sure" type="number" class="input" value="40" /></div>
    </div>
    <label class="fld">Malzemeler</label>
    <div id="nr-ings"></div>
    <button class="btn btn-sm mt" onclick="addNrIng()">+ Malzeme Satırı Ekle</button>
    <div class="mt"><label class="fld">Yapılış Adımları (her satıra bir adım)</label><textarea id="nr-steps" class="textarea" rows="4" placeholder="1. Soğanı doğrayın..."></textarea></div>
    <div class="mt"><label class="fld">İpucu / Not</label><input id="nr-tip" class="input" /></div>
    <div class="row mt"><button class="btn btn-primary" onclick="saveNewRecipe()">Tarifi Kaydet</button></div>
  `);
  window._nrIngOpts = ingOpts;
  addNrIng(); addNrIng(); addNrIng();
}
function addNrIng() {
  const row = document.createElement('div');
  row.className = 'row mb nr-ing-row';
  row.innerHTML = `<select class="select nr-k" style="flex:2">${window._nrIngOpts}</select><input type="number" class="input nr-g" style="width:110px" placeholder="gram" value="200" /><button class="btn btn-sm btn-danger" onclick="this.parentElement.remove()">✕</button>`;
  $('#nr-ings').appendChild(row);
}
async function saveNewRecipe() {
  const malzemeler = $$('.nr-ing-row').map(r => [$('.nr-k', r).value, Number($('.nr-g', r).value)]).filter(x => x[1] > 0);
  const adimlar = $('#nr-steps').value.split('\n').map(s => s.trim()).filter(Boolean);
  await api('/api/recipes', {
    method: 'POST',
    body: {
      ad: $('#nr-ad').value, kategori: $('#nr-kat').value, yontem: $('#nr-yontem').value,
      bolge: $('#nr-bolge').value, porsiyon: Number($('#nr-pors').value),
      hazirlik_dk: 15, pisirme_dk: Math.max(5, Number($('#nr-sure').value) - 15),
      malzemeler, adimlar, ipucu: $('#nr-tip').value,
    },
  });
  toast('Özel tarif kütüphaneye eklendi!');
  closeModal();
  renderRecipes();
}

// ============================================================================
// 3. MENÜ PLANLAYICI
// ============================================================================
async function renderPlan() {
  const el = $('#page-content');
  el.innerHTML = `
    <div class="card mb">
      <div class="card-head"><h3>✨ Akıllı Menü Oluşturucu (Günlük / Gecelik / Haftalık)</h3></div>
      <div class="grid g-4">
        <div><label class="fld">Başlangıç Tarihi</label><input id="pl-start" type="date" class="input" value="${S.planStart}" /></div>
        <div><label class="fld">Plan Türü</label>
          <select id="pl-type" class="select">
            <option value="haftalik">Haftalık (7 gün — 3 öğün)</option>
            <option value="gunluk">Günlük (1 gün — 3 öğün)</option>
            <option value="gecelik">Gecelik / Akşam Menüsü (1 akşam)</option>
            <option value="3gun">3 Günlük Plan</option>
          </select>
        </div>
        <div><label class="fld">Mutfak Modu</label>
          <select id="pl-mode" class="select">
            <option value="ekonomik">Ekonomik &amp; Dengeli</option>
            <option value="yoresel">Balıkesir / Marmara / Ege Yöresel</option>
            <option value="hafif">Hafif / Kalori Kontrollü</option>
            <option value="pratik">Pratik (35 dk altı)</option>
          </select>
        </div>
        <div><label class="fld">Günlük Bütçe Hedefi (TL, opsiyonel)</label><input id="pl-budget" type="number" class="input" placeholder="ör. 650" /></div>
      </div>
      <div class="row mt">
        <label class="chip-check"><input type="checkbox" id="pl-stock" checked /> Eldeki stokları önceliklendir</label>
        <button class="btn btn-primary" onclick="suggestPlan()">✨ Menü Öner</button>
        <button class="btn" onclick="planToShopping()">🛒 Eksikleri Alışveriş Listesine Aktar</button>
      </div>
      <div id="pl-preview" class="mt"></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>📅 Kayıtlı Menü Planı</h3>
        <div class="row">
          <button class="btn btn-sm" onclick="shiftPlan(-7)">◀ Önceki Hafta</button>
          <button class="btn btn-sm" onclick="S.planStart=todayISO();renderPlan()">Bugün</button>
          <button class="btn btn-sm" onclick="shiftPlan(7)">Sonraki Hafta ▶</button>
        </div>
      </div>
      <div id="pl-calendar" class="grid g-2"></div>
    </div>
  `;
  loadSavedPlan();
}

function shiftPlan(delta) {
  const d = new Date(S.planStart);
  d.setDate(d.getDate() + delta);
  S.planStart = d.toISOString().slice(0, 10);
  renderPlan();
}

async function suggestPlan() {
  const tp = $('#pl-type').value;
  const days = tp === 'haftalik' ? 7 : (tp === '3gun' ? 3 : 1);
  const ogunler = tp === 'gecelik' ? ['aksam'] : ['kahvalti', 'ogle', 'aksam'];
  const d = await api('/api/plan/suggest', {
    method: 'POST',
    body: {
      baslangic: $('#pl-start').value, gun_sayisi: days, ogunler,
      gunluk_butce: Number($('#pl-budget').value) || null,
      mod: $('#pl-mode').value, stok_oncelik: $('#pl-stock').checked,
    },
  });
  S.lastSuggestedPlan = d;
  $('#pl-preview').innerHTML = `
    <div class="card" style="background:var(--primary-soft);border-color:#bddac9">
      <div class="row between mb">
        <div><strong>Önerilen Plan (${d.gun_sayisi} gün · ${d.porsiyon} porsiyon)</strong> — Tahmini Toplam: <strong>${tl(d.toplam_maliyet)}</strong></div>
        <div class="row">
          <button class="btn btn-sm btn-primary" onclick="applySuggestedPlan(true)">✓ Planı Uygula (Üzerine Yaz)</button>
          <button class="btn btn-sm" onclick="applySuggestedPlan(false)">+ Mevcut Plana Ekle</button>
        </div>
      </div>
      <div class="grid g-2">
        ${d.gunler.map(g => `
          <div class="day-card">
            <div class="row between"><strong>${esc(g.tarih)}</strong><span class="small muted">~${g.kisi_basi_kcal} kcal/kişi · ${tl(g.tahmini_maliyet)}</span></div>
            ${g.ogeler.map(it => `<div class="small"><span class="badge">${esc(S.meta.ogunler[it.ogun] || it.ogun)}</span> <a href="#" onclick="openRecipeModal('${it.recipe_id}');return false">${esc(it.ad)}</a> <span class="muted">(${it.kcal} kcal · ${tl(it.maliyet)})</span></div>`).join('')}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

async function applySuggestedPlan(overwrite) {
  if (!S.lastSuggestedPlan) return;
  await api('/api/plan/apply', { method: 'POST', body: { gunler: S.lastSuggestedPlan.gunler, uzerine_yaz: overwrite } });
  toast('Menü planı kaydedildi!');
  $('#pl-preview').innerHTML = '';
  loadSavedPlan();
}

async function loadSavedPlan() {
  const d = await api(`/api/plan?start=${S.planStart}&days=7`);
  const byDate = {};
  for (let i = 0; i < 7; i++) {
    const dt = new Date(S.planStart); dt.setDate(dt.getDate() + i);
    byDate[dt.toISOString().slice(0, 10)] = [];
  }
  d.ogeler.forEach(it => { (byDate[it.tarih] = byDate[it.tarih] || []).push(it); });
  $('#pl-calendar').innerHTML = Object.entries(byDate).map(([dt, list]) => {
    const cost = list.reduce((a, x) => a + (x.maliyet || 0), 0);
    const kcal = list.reduce((a, x) => a + (x.kcal_pp || 0), 0);
    return `
      <div class="day-card">
        <div class="row between">
          <strong>${dt} ${dt === todayISO() ? '<span class="badge b-accent">Bugün</span>' : ''}</strong>
          <span class="small muted">${list.length ? `~${kcal} kcal · ${tl(cost)}` : 'Boş'}</span>
        </div>
        ${list.map(it => `
          <div class="meal-item">
            <div>
              <span class="badge b-primary">${esc(S.meta.ogunler[it.ogun] || it.ogun)}</span>
              <strong style="cursor:pointer;margin-left:5px" onclick="openRecipeModal('${it.recipe_id}', ${it.porsiyon})">${esc(it.tarif_ad || it.recipe_id)}</strong>
              <div class="small muted">${it.porsiyon} pors. · ${it.kcal_pp || 0} kcal · ${tl(it.maliyet)}</div>
            </div>
            <div class="row">
              ${it.durum === 'pisti'
                ? '<span class="badge b-ok">✓ Pişti</span>'
                : `<button class="btn btn-sm btn-primary" onclick="markCooked(${it.id})">Pişti</button>`}
              <button class="btn btn-sm btn-ghost" onclick="delPlanItem(${it.id})">✕</button>
            </div>
          </div>
        `).join('') || '<div class="small muted">Planlanmış yemek yok.</div>'}
      </div>
    `;
  }).join('');
}

async function delPlanItem(id) {
  await api(`/api/plan/item/${id}`, { method: 'DELETE' });
  loadSavedPlan();
}

async function planToShopping() {
  const d = await api('/api/plan/to-shopping', {
    method: 'POST',
    body: { baslangic: S.planStart, gun_sayisi: 7, stok_dus: true, listeye_ekle: true },
  });
  toast(`${d.kalemler.length} eksik malzeme alışveriş listesine aktarıldı (~${tl(d.toplam_tl)})`);
}

// ============================================================================
// 4. DAVET & MİSAFİR PLANLAYICI
// ============================================================================
async function renderEvents() {
  const el = $('#page-content');
  const [evData, gData] = await Promise.all([api('/api/events'), api('/api/guests')]);
  $('#topbar-actions').innerHTML = `
    <button class="btn btn-accent btn-sm" onclick="openNewEventModal()">+ Yeni Davet Planla</button>
    <button class="btn btn-sm" onclick="openNewGuestModal()">+ Misafir Ekle</button>
  `;

  el.innerHTML = `
    <div class="grid g-2">
      <div class="card">
        <div class="card-head"><h3>🎉 Davetlerim (${evData.davetler.length})</h3></div>
        ${evData.davetler.map(ev => `
          <div class="meal-item mb" style="margin-bottom:8px;cursor:pointer;${ev.id === S.activeEventId ? 'border-color:var(--primary);background:var(--primary-soft)' : ''}" onclick="showEventDetail(${ev.id})">
            <div>
              <strong>${esc(ev.ad)}</strong>
              <div class="small muted">${esc(ev.tarih)} ${esc(ev.saat)} · ${esc(S.meta.davet_turleri[ev.tur] || ev.tur)} · ${ev.yetiskin}Y+${ev.cocuk}Ç</div>
              <div class="small muted">${ev.yemek_sayisi} yemek · ${ev.misafir_sayisi} kayıtlı misafir · Tahmini ${tl(ev.tahmini_maliyet)}</div>
            </div>
            <span class="badge b-accent">${esc(ev.durum)}</span>
          </div>
        `).join('') || '<p class="muted">Henüz davet kaydı yok. "Yeni Davet Planla" ile misafirlerin sağlık/alerjen profillerine göre akıllı davet menüsü oluşturun.</p>'}

        <div class="card-head mt" style="border-top:1px solid var(--border);padding-top:14px"><h3>👥 Kayıtlı Misafirler (${gData.misafirler.length})</h3></div>
        ${gData.misafirler.map(g => {
          const p = g.profil || {};
          return `
            <div class="meal-item" style="margin-bottom:6px">
              <div>
                <strong>${esc(g.ad)}</strong> <span class="small muted">(${esc(g.yakinlik || 'Misafir')})</span>
                <div class="small muted">
                  ${p.diyet && p.diyet !== 'hepsi' ? `<span class="badge b-ok">${esc(p.diyet)}</span> ` : ''}
                  ${(p.alerjiler || []).map(a => `<span class="badge b-danger">Alerji: ${esc(S.meta.alerjenler[a] || a)}</span>`).join(' ')}
                  ${(p.saglik || []).map(s => `<span class="badge b-warn">${esc(S.meta.saglik_kosullari[s] || s)}</span>`).join(' ')}
                </div>
              </div>
              <button class="btn btn-sm btn-ghost" onclick="delGuest(${g.id})">✕</button>
            </div>
          `;
        }).join('')}
      </div>

      <div id="event-detail-box" class="card">
        <div class="muted">Detaylarını görmek için soldan bir davet seçin veya yeni davet oluşturun.</div>
      </div>
    </div>
  `;
  if (S.activeEventId) showEventDetail(S.activeEventId);
  else if (evData.davetler.length) showEventDetail(evData.davetler[0].id);
}

async function showEventDetail(eid) {
  S.activeEventId = eid;
  const d = await api(`/api/events/${eid}`);
  const ev = d.davet;
  const users = S.meta.kullanicilar || [];
  $('#event-detail-box').innerHTML = `
    <div class="row between mb">
      <div>
        <h3 style="margin:0">${esc(ev.ad)}</h3>
        <div class="small muted">${esc(ev.tarih)} ${esc(ev.saat)} · ${ev.yetiskin} yetişkin, ${ev.cocuk} çocuk · Bütçe: ${ev.butce ? tl(ev.butce) : 'Belirsiz'} · Tahmini: <strong>${tl(ev.tahmini_maliyet)}</strong></div>
      </div>
      <div class="row">
        <button class="btn btn-sm btn-primary" onclick="eventToShopping(${ev.id})">🛒 Eksikleri Listeye Aktar</button>
        <button class="btn btn-sm btn-danger" onclick="delEvent(${ev.id})">Sil</button>
      </div>
    </div>

    ${ev.misafirler.length ? `<div class="row mb">${ev.misafirler.map(g => `<span class="badge b-primary">👤 ${esc(g.ad)}</span>`).join('')}</div>` : ''}

    <h4 class="mt">🍽️ Davet Menüsü (${ev.ogeler.length} yemek)</h4>
    ${ev.ogeler.map(it => `
      <div class="meal-item" style="margin-bottom:6px">
        <div>
          <span class="badge">${esc(it.kurs)}</span>
          <strong style="cursor:pointer;margin-left:5px" onclick="openRecipeModal('${it.recipe_id}', ${it.porsiyon})">${esc(it.tarif_ad || it.recipe_id)}</strong>
          <span class="small muted">(${it.porsiyon} pors. · ${tl(it.maliyet)})</span>
          ${(it.uyarilar || []).length ? `<div class="small" style="color:var(--danger)">⚠️ ${it.uyarilar.map(esc).join(' | ')}</div>` : '<div class="small" style="color:var(--ok)">✓ Tüm aile ve misafirlere uygun</div>'}
        </div>
        <button class="btn btn-sm btn-ghost" onclick="delEventItem(${ev.id}, ${it.id})">✕</button>
      </div>
    `).join('') || '<div class="small muted">Menüde henüz yemek yok.</div>'}

    <div class="row between mt" style="border-top:1px solid var(--border);padding-top:12px">
      <h4 style="margin:0">⏱️ Geriye Dönük Hazırlık Zaman Çizelgesi</h4>
      <button class="btn btn-sm" onclick="regenTimeline(${ev.id})">🔄 Çizelgeyi Yenile</button>
    </div>
    <div class="mt">
      ${ev.gorevler.map(t => `
        <div class="meal-item" style="margin-bottom:6px">
          <label class="row" style="cursor:pointer;flex:1">
            <input type="checkbox" ${t.tamam ? 'checked' : ''} onchange="toggleTask(${ev.id}, ${t.id}, this.checked)" />
            <div style="${t.tamam ? 'text-decoration:line-through;opacity:.6' : ''}">
              <span class="badge b-warn">${esc(t.zaman)}</span> <strong>${esc(t.baslik)}</strong>
              <div class="small muted">${esc(t.aciklama)}</div>
            </div>
          </label>
          <select class="select" style="width:120px;font-size:12px;padding:4px" onchange="assignTask(${ev.id}, ${t.id}, this.value)">
            <option value="">Atanmadı</option>
            ${users.map(u => `<option value="${u.id}" ${t.atanan == u.id ? 'selected' : ''}>${esc(u.ad)}</option>`).join('')}
          </select>
        </div>
      `).join('') || '<div class="small muted">Hazırlık görevi yok.</div>'}
    </div>
  `;
}

async function openNewEventModal() {
  const gData = await api('/api/guests');
  const turOpts = Object.entries(S.meta.davet_turleri).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  openModal('Yeni Davet Planla & Akıllı Menü Öner', `
    <div class="grid g-3 mb">
      <div><label class="fld">Davet Adı</label><input id="ne-ad" class="input" placeholder="ör. Cumartesi Aile Yemeği" /></div>
      <div><label class="fld">Davet Türü</label><select id="ne-tur" class="select">${turOpts}</select></div>
      <div><label class="fld">Tarih &amp; Saat</label><div class="row"><input id="ne-tarih" type="date" class="input" value="${todayISO()}" style="flex:1" /><input id="ne-saat" type="time" class="input" value="19:00" style="width:95px" /></div></div>
      <div><label class="fld">Yetişkin Sayısı</label><input id="ne-yet" type="number" class="input" value="8" /></div>
      <div><label class="fld">Çocuk Sayısı</label><input id="ne-coc" type="number" class="input" value="3" /></div>
      <div><label class="fld">Bütçe (TL)</label><input id="ne-butce" type="number" class="input" value="3000" /></div>
    </div>
    <label class="fld">Katılacak Kayıtlı Misafirler (alerjen ve sağlık durumları otomatik taranır!)</label>
    <div class="check-grid mb">
      ${gData.misafirler.map(g => `<label class="chip-check"><input type="checkbox" class="ne-guest" value="${g.id}" /> ${esc(g.ad)}</label>`).join('') || '<span class="small muted">Kayıtlı misafir yok</span>'}
    </div>
    <div class="row mb">
      <button class="btn btn-accent" onclick="previewEventMenu()">✨ Misafirlere Uygun Davet Menüsü Öner</button>
    </div>
    <div id="ne-preview"></div>
    <div class="row mt"><button class="btn btn-primary" onclick="saveNewEvent()">Daveti &amp; Hazırlık Çizelgesini Kaydet</button></div>
  `);
  S.lastSuggestedEvent = null;
}

async function previewEventMenu() {
  const gids = $$('.ne-guest:checked').map(c => Number(c.value));
  const d = await api('/api/events/suggest', {
    method: 'POST',
    body: {
      tur: $('#ne-tur').value, yetiskin: Number($('#ne-yet').value), cocuk: Number($('#ne-coc').value),
      butce: Number($('#ne-butce').value) || null, tarih: $('#ne-tarih').value, misafir_idler: gids,
    },
  });
  S.lastSuggestedEvent = d;
  $('#ne-preview').innerHTML = `
    <div class="card" style="background:var(--surface-2)">
      <div class="row between mb">
        <strong>Önerilen Menü (${d.porsiyon} porsiyon)</strong>
        <span>Tahmini: <strong>${tl(d.tahmini_maliyet)}</strong> ${d.butce_fark !== null ? `(${d.butce_fark >= 0 ? 'Bütçe içinde +' : 'Aşım '}${tl(d.butce_fark)})` : ''}</span>
      </div>
      ${d.ogeler.map(it => `
        <div class="small" style="margin-bottom:5px">
          <span class="badge">${esc(it.kurs)}</span> <strong>${esc(it.ad)}</strong> (${tl(it.maliyet)})
          ${it.uyarilar.length ? `<span style="color:var(--danger)"> · ⚠️ ${it.uyarilar.map(esc).join(', ')}</span>` : '<span style="color:var(--ok)"> · ✓ Tam uyumlu</span>'}
        </div>
      `).join('')}
    </div>
  `;
}

async function saveNewEvent() {
  const gids = $$('.ne-guest:checked').map(c => Number(c.value));
  const d = await api('/api/events', {
    method: 'POST',
    body: {
      ad: $('#ne-ad').value || 'Yeni Davet', tur: $('#ne-tur').value, tarih: $('#ne-tarih').value,
      saat: $('#ne-saat').value, yetiskin: Number($('#ne-yet').value), cocuk: Number($('#ne-coc').value),
      butce: Number($('#ne-butce').value) || 0, misafir_idler: gids,
      ogeler: S.lastSuggestedEvent?.ogeler || [],
    },
  });
  S.activeEventId = d.id;
  toast('Davet ve geriye dönük hazırlık zaman çizelgesi oluşturuldu!');
  closeModal();
  renderEvents();
}

async function delEvent(eid) { await api(`/api/events/${eid}`, { method: 'DELETE' }); S.activeEventId = null; renderEvents(); }
async function delEventItem(eid, iid) { await api(`/api/events/${eid}/items/${iid}`, { method: 'DELETE' }); showEventDetail(eid); }
async function regenTimeline(eid) { await api(`/api/events/${eid}/generate-timeline`, { method: 'POST' }); showEventDetail(eid); }
async function toggleTask(eid, tid, tamam) { await api(`/api/events/${eid}/tasks/${tid}`, { method: 'PUT', body: { tamam } }); showEventDetail(eid); }
async function assignTask(eid, tid, uid) { await api(`/api/events/${eid}/tasks/${tid}`, { method: 'PUT', body: { atanan: uid ? Number(uid) : null } }); }
async function eventToShopping(eid) {
  const d = await api(`/api/events/${eid}/to-shopping`, { method: 'POST', body: { stok_dus: true, listeye_ekle: true } });
  toast(`Davet için ${d.kalemler.length} eksik malzeme alışveriş listesine eklendi (~${tl(d.toplam_tl)})`);
}

function openNewGuestModal() {
  const aler = Object.entries(S.meta.alerjenler).map(([k, v]) => `<label class="chip-check"><input type="checkbox" class="ng-al" value="${k}" /> ${esc(v)}</label>`).join('');
  const sag = Object.entries(S.meta.saglik_kosullari).map(([k, v]) => `<label class="chip-check"><input type="checkbox" class="ng-sg" value="${k}" /> ${esc(v)}</label>`).join('');
  const diy = Object.entries(S.meta.diyetler).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  openModal('Yeni Misafir Profili Ekle', `
    <div class="grid g-3 mb">
      <div><label class="fld">Ad Soyad / Hitap</label><input id="ng-ad" class="input" placeholder="ör. Halime Hala" /></div>
      <div><label class="fld">Yakınlık</label><input id="ng-yak" class="input" placeholder="Akraba / Komşu / Arkadaş" /></div>
      <div><label class="fld">Diyet Tercihi</label><select id="ng-diy" class="select">${diy}</select></div>
    </div>
    <label class="fld">Alerjenler</label><div class="check-grid mb">${aler}</div>
    <label class="fld">Sağlık Durumları</label><div class="check-grid mb">${sag}</div>
    <div class="mt"><label class="fld">Özel Not</label><input id="ng-not" class="input" /></div>
    <div class="row mt"><button class="btn btn-primary" onclick="saveGuest()">Misafiri Kaydet</button></div>
  `);
}
async function saveGuest() {
  await api('/api/guests', {
    method: 'POST',
    body: {
      ad: $('#ng-ad').value, yakinlik: $('#ng-yak').value,
      profil: {
        diyet: $('#ng-diy').value,
        alerjiler: $$('.ng-al:checked').map(c => c.value),
        saglik: $$('.ng-sg:checked').map(c => c.value),
        not: $('#ng-not').value,
      },
    },
  });
  toast('Misafir kaydedildi!');
  closeModal();
  renderEvents();
}
async function delGuest(id) { await api(`/api/guests/${id}`, { method: 'DELETE' }); renderEvents(); }
