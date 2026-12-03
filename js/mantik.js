// Uygulamanın kuralları. Ekran, telefon kaydı veya internet kullanmaz.

/**
 * @typedef {{id: string, tarih: string, tur: string, hareket: string, kilo: number, tekrar: number,
 *   olusturma: number, guncelleme: number, silindi: boolean, bekliyor?: boolean}} Set_
 */

export const TURLER = ['Push', 'Pull', 'Leg', 'Upper', 'Lower'];

/** @param {Date} d */
export function yerelTarih(d) {
  const iki = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

/** @param {string} tarih */
export const ayAnahtari = tarih => tarih.slice(0, 7);

const sirala = (/** @type {Set_} */ a, /** @type {Set_} */ b) =>
  a.olusturma - b.olusturma || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** @param {Set_[]} setler */
const gorunen = setler => setler.filter(s => !s.silindi).sort(sirala);

/** O gün en son başlanan tür. @param {Set_[]} setler @param {string} tarih */
function sonBaslanan(setler, tarih) {
  const turler = new Set(setler.filter(s => s.tarih === tarih).map(s => s.tur));
  return [...turler].pop() ?? null;
}

/** @param {Set_[]} setler @param {string} tarih */
export function varsayilanTur(setler, tarih) {
  const g = gorunen(setler);
  const oGun = sonBaslanan(g, tarih);
  if (oGun) return oGun;
  const onceki = g.filter(s => s.tarih < tarih).map(s => s.tarih).sort().pop();
  if (!onceki) return TURLER[0];
  const son = /** @type {string} */ (sonBaslanan(g, onceki));
  return TURLER[(TURLER.indexOf(son) + 1) % TURLER.length];
}

const adDuzelt = (/** @type {string} */ ad) => ad.normalize('NFC').trim().replace(/\s+/g, ' ');

/** "Incline", "İncline" ve "ıncline" aynı anahtarı verir. @param {string} ad */
export const hareketAnahtari = ad => adDuzelt(ad).replace(/[Iİı]/g, 'i').toLowerCase().replace(/i̇/g, 'i').normalize('NFC');

/** @param {{hareket: string, kilo: string, tekrar: string}} giris */
export function dogrulaSet(giris) {
  /** @type {{hareket?: string, kilo?: string, tekrar?: string}} */
  const hata = {};
  const hareket = adDuzelt(giris.hareket);
  const k = giris.kilo.trim(), t = giris.tekrar.trim();
  const kilo = /^\d{1,3}([.,]\d{1,2})?$/.test(k) ? Number(k.replace(',', '.')) : NaN;
  const tekrar = /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  if (!hareket) hata.hareket = 'Hareket seç veya yaz.';
  else if (hareket.length > 60) hata.hareket = 'Hareket adı en fazla 60 harf olabilir.';
  if (!(kilo >= 0 && kilo <= 999)) hata.kilo = 'Kilo 0 ile 999 arasında olmalı.';
  if (!(tekrar >= 1 && tekrar <= 999)) hata.tekrar = 'Tekrar 1 ile 999 arasında tam sayı olmalı.';
  return { hata, gecerli: Object.keys(hata).length === 0, deger: { hareket, kilo, tekrar } };
}

/** @param {string} metin */
export function dogrulaSetSayisi(metin) {
  const t = metin.trim();
  const sayi = /^\d{1,2}$/.test(t) ? Number(t) : NaN;
  return sayi >= 1 && sayi <= 20 ? { sayi, hata: '' } : { sayi: 0, hata: 'Set sayısı 1 ile 20 arasında olmalı.' };
}

/**
 * Aynı kilo ve tekrarla birden çok set. Her biri sonradan ayrı düzeltilebilir.
 * @param {{tarih: string, tur: string, hareket: string, kilo: number, tekrar: number}} deger
 * @param {number} sayi @param {number} simdi @param {() => string} kimlik @returns {Set_[]}
 */
export const setleriOlustur = (deger, sayi, simdi, kimlik) => Array.from({ length: sayi }, (_, i) => ({
  id: kimlik(), tarih: deger.tarih, tur: deger.tur, hareket: deger.hareket, kilo: deger.kilo, tekrar: deger.tekrar,
  olusturma: simdi + i, guncelleme: simdi + i, silindi: false,
}));

/** @param {Set_[]} setler @param {string} tur */
export function hareketListesi(setler, tur) {
  /** @type {Map<string, string>} */
  const m = new Map();
  const yeniOnce = gorunen(setler).filter(s => s.tur === tur)
    .sort((a, b) => (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : sirala(b, a)));
  for (const s of yeniOnce) {
    const k = hareketAnahtari(s.hareket);
    if (!m.has(k)) m.set(k, s.hareket);
  }
  return [...m.values()];
}

/** @param {Set_[]} setler @param {string} hareket @param {string} tarih */
export function gecenSefer(setler, hareket, tarih) {
  const k = hareketAnahtari(hareket);
  const uygun = gorunen(setler).filter(s => s.tarih < tarih && hareketAnahtari(s.hareket) === k);
  const gun = uygun.map(s => s.tarih).sort().pop();
  return uygun.filter(s => s.tarih === gun).pop() ?? null;
}

/** @param {Set_[]} setler @param {string} tarih */
export function gunOzeti(setler, tarih) {
  /** @type {{tur: string, hareketler: {ad: string, anahtar: string, setler: Set_[]}[]}[]} */
  const sonuc = [];
  for (const s of gorunen(setler)) {
    if (s.tarih !== tarih) continue;
    let t = sonuc.find(x => x.tur === s.tur);
    if (!t) sonuc.push(t = { tur: s.tur, hareketler: [] });
    const anahtar = hareketAnahtari(s.hareket);
    let h = t.hareketler.find(x => x.anahtar === anahtar);
    if (!h) t.hareketler.push(h = { ad: s.hareket, anahtar, setler: [] });
    h.setler.push(s);
  }
  return sonuc;
}

/** Dosyaya gidecek alanlar, hep aynı sırada. @param {Set_} s @returns {Set_} */
const sade = s => ({
  id: s.id, tarih: s.tarih, tur: s.tur, hareket: s.hareket, kilo: s.kilo, tekrar: s.tekrar,
  olusturma: s.olusturma, guncelleme: s.guncelleme, silindi: s.silindi,
});

/** @param {Set_} a @param {Set_} b */
export const ayniSet = (a, b) => JSON.stringify(sade(a)) === JSON.stringify(sade(b));

/** Yeni olan kazanır. Zaman eşitse sonuç yine hep aynıdır. @param {Set_} a @param {Set_} b */
function kazanan(a, b) {
  if (a.guncelleme !== b.guncelleme) return a.guncelleme > b.guncelleme ? a : b;
  return JSON.stringify(sade(a)) >= JSON.stringify(sade(b)) ? a : b;
}

/** @param {Set_[]} a @param {Set_[]} b */
export function birlestir(a, b) {
  /** @type {Map<string, Set_>} */
  const m = new Map();
  for (const s of [...a, ...b]) {
    const v = m.get(s.id);
    m.set(s.id, v ? kazanan(v, s) : s);
  }
  return [...m.values()].map(sade).sort(sirala);
}

/** @param {Set_[]} setler */
export const dosyaYaz = setler => JSON.stringify({ surum: 1, setler: setler.map(sade).sort(sirala) }, null, 1) + '\n';

/** @param {any} s */
const gecerliSet = s => s !== null && typeof s === 'object'
  && typeof s.id === 'string' && s.id !== ''
  && typeof s.tarih === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s.tarih)
  && TURLER.includes(s.tur)
  && typeof s.hareket === 'string' && s.hareket.trim() !== ''
  && Number.isFinite(s.kilo) && Number.isInteger(s.tekrar)
  && Number.isFinite(s.olusturma) && Number.isFinite(s.guncelleme)
  && typeof s.silindi === 'boolean';

/** Bozuk veya tanınmayan dosyada hata verir. @param {string} metin @returns {Set_[]} */
export function dosyaOku(metin) {
  let v;
  try { v = JSON.parse(metin); } catch { throw new Error('Kayıt dosyası bozuk.'); }
  if (v?.surum !== 1 || !Array.isArray(v.setler) || !v.setler.every(gecerliSet)) throw new Error('Kayıt dosyası bozuk.');
  return v.setler.map(sade);
}
