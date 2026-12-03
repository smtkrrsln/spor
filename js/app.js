// Ekranlar. Kullanıcının yazdığı her şey düz metin olarak basılır.
import * as depo from './depo.js';
import { githubOlustur, repoDuzelt } from './github.js';
import { esitleyiciOlustur } from './esitle.js';
import { TURLER, dogrulaSet, dogrulaSetSayisi, gecenSefer, gunOzeti, hareketAnahtari, hareketListesi, setleriOlustur, varsayilanTur, yerelTarih } from './mantik.js';

/** @typedef {import('./mantik.js').Set_} Set_ */

/** @param {string} id @returns {any} */
const $ = id => document.getElementById(id);
const esitleyici = esitleyiciOlustur({ depo, githubOlustur });

/** @type {Set_[]} */
let setler = [];
let bugun = yerelTarih(new Date());
let gun = bugun;            // kayıt yapılan gün
let tur = TURLER[0];
let ay = bugun.slice(0, 7); // takvimde görünen ay
let secili = bugun;         // takvimde seçili gün
let duzenlenen = '';

/** @param {string} ad @param {{[k: string]: any}} [ozellik] @param {...(Node | string)} icerik */
function el(ad, ozellik = {}, ...icerik) {
  const e = document.createElement(ad);
  for (const [k, v] of Object.entries(ozellik)) {
    if (k.startsWith('aria')) e.setAttribute(k, v); else /** @type {any} */ (e)[k] = v;
  }
  e.append(...icerik);
  return e;
}

/** @param {string} t */
function gunNesnesi(t) {
  const [y, a, g] = t.split('-').map(Number);
  return new Date(y, a - 1, g);
}
/** @param {string} t @param {Intl.DateTimeFormatOptions} [ek] */
function kisaTarih(t, ek = {}) {
  const yil = t.slice(0, 4) === bugun.slice(0, 4) ? {} : { year: /** @type {const} */ ('numeric') };
  return gunNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...yil, ...ek });
}
const uzunTarih = (/** @type {string} */ t) => kisaTarih(t, { weekday: 'long' });
const kiloYaz = (/** @type {number} */ k) => k.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const setYazisi = (/** @type {Set_} */ s) => `${kiloYaz(s.kilo)} kg × ${s.tekrar}`;

/** @type {any} */
let mesajSure;
/** @param {string} m */
function mesaj(m) {
  $('mesaj').textContent = m;
  clearTimeout(mesajSure);
  mesajSure = setTimeout(() => { $('mesaj').textContent = ''; }, 4000);
}

async function yenile() {
  setler = await depo.tumSetler();
  ciz();
}

function ciz() { cizBugun(); cizTakvim(); cizDurum(); }

// ---- Bugün ----
function kutulariBosalt() {
  for (const k of ['hareket', 'kilo', 'tekrar']) $(k).value = '';
  $('set').value = '1';
  hatalar({});
}

function cizBugun() {
  const gecmis = gun !== bugun;
  $('bugun-baslik').textContent = gecmis ? 'Geçmiş gün' : 'Bugün';
  $('bugun-tarih').textContent = uzunTarih(gun);
  $('gecmis-uyari').hidden = !gecmis;
  $('gecmis-yazi').textContent = `${kisaTarih(gun)} için ekliyorsun.`;

  const oncekiler = setler.filter(s => !s.silindi && s.tarih < gun);
  const onceki = oncekiler.map(s => s.tarih).sort().pop();
  $('sira').textContent = onceki
    ? `Önceki: ${gunOzeti(setler, onceki).map(t => t.tur).join(' ve ')} (${kisaTarih(onceki)}). Sıradaki: ${varsayilanTur(oncekiler, gun)}`
    : '';

  $('turler').replaceChildren(...TURLER.map(t => el('button', {
    type: 'button', textContent: t, 'aria-pressed': String(t === tur),
    onclick: () => { tur = t; kutulariBosalt(); cizBugun(); },
  })));
  cizHareket();
  $('bugun-ozet').replaceChildren(...ozetParcalari(gunOzeti(setler, gun)));
}

function cizHareket() {
  const anahtar = hareketAnahtari($('hareket').value);
  $('hareketler').replaceChildren(...hareketListesi(setler, tur).map(h => el('button', {
    type: 'button', textContent: h, 'aria-pressed': String(hareketAnahtari(h) === anahtar),
    onclick: () => { $('hareket').value = h; doldur(); hatalar({}); cizHareket(); },
  })));
  const g = anahtar ? gecenSefer(setler, anahtar, gun) : null;
  $('gecen').textContent = g ? `Geçen sefer (${kisaTarih(g.tarih)}): ${setYazisi(g)}` : '';
}

/** Kutulara o günkü son seti, yoksa geçen seferki seti yazar. */
function doldur() {
  const k = hareketAnahtari($('hareket').value);
  const oGun = gunOzeti(setler, gun).flatMap(t => t.hareketler).filter(h => h.anahtar === k)
    .flatMap(h => h.setler).sort((a, b) => a.olusturma - b.olusturma).pop();
  const s = oGun ?? gecenSefer(setler, k, gun);
  $('kilo').value = s ? kiloYaz(s.kilo) : '';
  $('tekrar').value = s ? String(s.tekrar) : '';
}

/** @param {{[k: string]: string | undefined}} h */
function hatalar(h) {
  for (const k of ['hareket', 'kilo', 'set', 'tekrar']) {
    $('hata-' + k).textContent = h[k] ?? '';
    $(k).setAttribute('aria-invalid', String(Boolean(h[k])));
  }
}

const kimlik = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');

let kaydediliyor = false;
$('form').onsubmit = async (/** @type {Event} */ e) => {
  e.preventDefault();
  if (kaydediliyor) return;
  const d = dogrulaSet({ hareket: $('hareket').value, kilo: $('kilo').value, tekrar: $('tekrar').value });
  const adet = dogrulaSetSayisi($('set').value);
  hatalar({ ...d.hata, set: adet.hata });
  if (!d.gecerli || adet.hata) return;
  const anahtar = hareketAnahtari(d.deger.hareket);
  d.deger.hareket = hareketListesi(setler, tur).find(h => hareketAnahtari(h) === anahtar) ?? d.deger.hareket;
  kaydediliyor = true;
  try {
    await depo.setleriYaz(setleriOlustur({ tarih: gun, tur, ...d.deger }, adet.sayi, Date.now(), kimlik));
    $('set').value = '1';
    mesaj(`${adet.sayi} set telefona kaydedildi`);
    planla();
    await yenile();
  } catch {
    mesaj('Set kaydedilemedi. Tekrar dene.');
  } finally { kaydediliyor = false; }
};
$('hareket').oninput = () => cizHareket();
$('bugune-don').onclick = () => gunAc(bugun);

/** @param {string} t */
function gunAc(t) {
  gun = t;
  tur = varsayilanTur(setler, t);
  kutulariBosalt();
  cizBugun();
}

/** @param {ReturnType<typeof gunOzeti>} ozet */
function ozetParcalari(ozet) {
  return ozet.flatMap(t => [
    el('h2', { textContent: t.tur }),
    ...t.hareketler.flatMap(h => [
      el('h3', { textContent: `${h.ad} · ${h.setler.length} set` }),
      ...h.setler.map((s, i) => el('button', {
        type: 'button', className: 'satir', 'aria-label': `${h.ad}, ${i + 1}. set, ${setYazisi(s)}, düzelt`,
        onclick: () => duzenle(s.id),
      }, el('span', { textContent: `${i + 1}. set` }), el('span', { textContent: setYazisi(s) }))),
    ]),
  ]);
}

// ---- Set düzeltme ----
/** @param {string} id */
function duzenle(id) {
  const s = setler.find(x => x.id === id);
  if (!s) return;
  duzenlenen = id;
  $('d-hareket').value = s.hareket;
  $('d-kilo').value = kiloYaz(s.kilo);
  $('d-tekrar').value = String(s.tekrar);
  $('d-hata').textContent = '';
  $('duzenle').showModal();
}

/** @param {Partial<Set_>} ek @param {string} yazi */
async function degistir(ek, yazi) {
  try {
    const s = (await depo.tumSetler()).find(x => x.id === duzenlenen);
    if (s) await depo.setYaz({ ...s, ...ek, guncelleme: Math.max(Date.now(), s.guncelleme + 1) });
  } catch {
    $('d-hata').textContent = 'Kaydedilemedi. Tekrar dene.';
    return;
  }
  $('duzenle').close();
  mesaj(yazi);
  planla();
  await yenile();
}
$('duzenle-form').onsubmit = (/** @type {Event} */ e) => {
  e.preventDefault();
  const d = dogrulaSet({ hareket: $('d-hareket').value, kilo: $('d-kilo').value, tekrar: $('d-tekrar').value });
  $('d-hata').textContent = Object.values(d.hata).join(' ');
  if (d.gecerli) degistir(d.deger, 'Set düzeltildi');
};
$('d-vazgec').onclick = () => $('duzenle').close();
$('d-sil').onclick = () => { if (confirm('Bu set silinsin mi?')) degistir({ silindi: true }, 'Set silindi'); };

// ---- Takvim ----
/** @param {number} fark */
function ayKaydir(fark) {
  const [y, a] = ay.split('-').map(Number);
  ay = yerelTarih(new Date(y, a - 1 + fark, 1)).slice(0, 7);
  cizTakvim();
}
$('ay-geri').onclick = () => ayKaydir(-1);
$('ay-ileri').onclick = () => ayKaydir(1);

function cizTakvim() {
  const [y, a] = ay.split('-').map(Number);
  const ilk = new Date(y, a - 1, 1);
  $('ay-baslik').textContent = ilk.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  $('ay-ileri').disabled = ay >= bugun.slice(0, 7);

  const parcalar = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(x => el('span', { textContent: x }));
  for (let i = 0; i < (ilk.getDay() + 6) % 7; i++) parcalar.push(el('span'));
  for (let n = 1; n <= new Date(y, a, 0).getDate(); n++) {
    const t = `${ay}-${String(n).padStart(2, '0')}`;
    const turleri = gunOzeti(setler, t).map(x => x.tur);
    parcalar.push(el('button', {
      type: 'button', disabled: t > bugun, className: `${turleri.length ? 'dolu' : ''} ${t === bugun ? 'bugun' : ''}`,
      'aria-pressed': String(t === secili), 'aria-label': `${uzunTarih(t)}, ${turleri.join(', ') || 'antrenman yok'}`,
      onclick: () => { secili = t; cizTakvim(); },
    }, String(n), ...turleri.map(x => el('small', { textContent: x }))));
  }
  $('izgara').replaceChildren(...parcalar);

  if (!secili.startsWith(ay)) { $('gun-ozet').replaceChildren(); return; }
  const ozet = gunOzeti(setler, secili);
  $('gun-ozet').replaceChildren(
    el('h2', { textContent: uzunTarih(secili) }),
    ...(ozet.length ? ozetParcalari(ozet) : [el('p', { className: 'soluk', textContent: 'Antrenman yok.' })]),
    el('div', { className: 'dugmeler' }, el('button', {
      type: 'button', textContent: ozet.length ? 'Bu güne set ekle' : 'Bu güne antrenman ekle',
      onclick: () => { gunAc(secili); ekran('bugun'); },
    })),
  );
}

// ---- Ayarlar ve GitHub ----
let calisiyor = false, sonHata = '';

async function cizDurum() {
  const [repo, token, bagli, son] = await Promise.all(['repo', 'token', 'bagli', 'sonGonderim'].map(depo.ayarOku));
  const bekleyen = setler.filter(s => s.bekliyor).length;
  const hazir = Boolean(repo && token);
  $('durum').textContent = calisiyor ? 'GitHub ile konuşuluyor…'
    : !hazir ? `GitHub'a bağlı değil. Gönderilmeyen: ${bekleyen} set.`
    : sonHata ? `${sonHata} Gönderilmeyen: ${bekleyen} set.`
    : bekleyen ? `${bekleyen} set gönderilmeyi bekliyor.`
    : bagli === repo ? "Bütün setler GitHub'da." : 'Henüz bağlanmadı.';
  $('son').textContent = son ? `Son gönderme: ${new Date(son).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}` : '';
  for (const id of ['simdi', 'geri-yukle']) $(id).disabled = !hazir || calisiyor;
  $('token-sil').disabled = !token || calisiyor;
  $('token').placeholder = token ? 'Kayıtlı (değiştirmek için yaz)' : 'Token';
}

/** Başarılıysa true. @param {() => Promise<any>} is */
async function github(is) {
  calisiyor = true;
  sonHata = '';
  await cizDurum();
  try {
    await is();
    return true;
  } catch (e) {
    sonHata = e instanceof Error ? e.message : 'Bir sorun oldu. Tekrar dene.';
    return false;
  } finally {
    calisiyor = false;
    await yenile();
  }
}

/** @type {any} */
let plan;
function planla(sure = 3000) {
  clearTimeout(plan);
  plan = setTimeout(async () => {
    if (!navigator.onLine || !(await depo.ayarOku('token'))) return;
    if (calisiyor) { planla(); return; }
    const bagli = await depo.ayarOku('bagli') === await depo.ayarOku('repo');
    if (!bagli || setler.some(s => s.bekliyor)) await github(esitleyici.gonder);
  }, sure);
}

$('ayar-form').onsubmit = async (/** @type {Event} */ e) => {
  e.preventDefault();
  if (calisiyor) { mesaj('Gönderim bitsin, sonra tekrar dene.'); return; }
  const repo = repoDuzelt($('repo').value), yeni = $('token').value.trim();
  const tokenUyari = yeni ? (/^[A-Za-z0-9_]+$/.test(yeni) ? '' : 'Token hatalı görünüyor. Baştan kopyala.')
    : (await depo.ayarOku('token')) ? '' : 'Token gir.';
  $('hata-repo').textContent = repo ? '' : 'Repo adını kullanici/repo şeklinde yaz.';
  $('hata-token').textContent = tokenUyari;
  if (!repo || tokenUyari) return;
  await depo.ayarYaz('repo', repo);
  if (yeni) await depo.ayarYaz('token', yeni);
  await depo.ayarSil('bagli');
  $('repo').value = repo;
  $('token').value = '';
  if (await github(esitleyici.gonder)) {
    mesaj('GitHub bağlandı');
    if (!$('hareket').value) gunAc(gun);
  }
};
$('simdi').onclick = async () => { if (await github(esitleyici.gonder)) mesaj("Bütün setler GitHub'da"); };
$('geri-yukle').onclick = async () => {
  let sayi = 0;
  if (!await github(async () => { sayi = await esitleyici.indir(); })) return;
  mesaj(`GitHub'da ${sayi} set bulundu`);
  if (!$('hareket').value) gunAc(gun);
  planla();
};
$('token-sil').onclick = async () => {
  if (!confirm("Token bu telefondan silinsin mi? Setlerin kalır ama GitHub'a gönderilmez.")) return;
  clearTimeout(plan);
  await depo.ayarSil('token');
  await depo.ayarSil('bagli');
  sonHata = '';
  await cizDurum();
  mesaj('Token telefondan silindi');
};

// ---- Genel ----
/** @type {any[]} */
const sekmeler = [...document.querySelectorAll('nav button')];
/** @param {string} ad */
function ekran(ad) {
  for (const b of sekmeler) {
    $(b.dataset.ekran).hidden = b.dataset.ekran !== ad;
    if (b.dataset.ekran === ad) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  scrollTo(0, 0);
}
for (const b of sekmeler) b.onclick = () => ekran(b.dataset.ekran);

function gunKontrol() {
  const yeni = yerelTarih(new Date());
  if (yeni === bugun) return;
  const bugundeydi = gun === bugun;
  if (secili === bugun) { secili = yeni; ay = yeni.slice(0, 7); }
  bugun = yeni;
  if (bugundeydi) gunAc(yeni);
  ciz();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { gunKontrol(); planla(500); }
});
addEventListener('online', () => planla(500));
setInterval(gunKontrol, 60000);

ekran('bugun');
try {
  await yenile();
  gunAc(bugun);
  $('repo').value = (await depo.ayarOku('repo')) ?? '';
  planla(1000);
} catch {
  mesaj('Telefon kaydı açılamadı. Uygulamayı kapatıp tekrar aç.');
}
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
