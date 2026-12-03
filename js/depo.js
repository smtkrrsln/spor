// Telefondaki kayıt (IndexedDB). İşlem diske yazılmadan bitti sayılmaz.
import { ayniSet, birlestir } from './mantik.js';

/** @typedef {import('./mantik.js').Set_} Set_ */

/** @type {Promise<IDBDatabase> | null} */
let acik = null;

function ac() {
  acik ??= new Promise((tamam, red) => {
    const i = indexedDB.open('spor-defteri', 1);
    i.onupgradeneeded = () => {
      i.result.createObjectStore('setler', { keyPath: 'id' });
      i.result.createObjectStore('ayarlar');
    };
    i.onsuccess = () => {
      i.result.onclose = () => { acik = null; };
      i.result.onversionchange = () => { i.result.close(); acik = null; };
      tamam(i.result);
    };
    i.onerror = () => { acik = null; red(i.error); };
  });
  return acik;
}

/**
 * @param {'setler' | 'ayarlar'} ad @param {IDBTransactionMode} mod
 * @param {(d: IDBObjectStore) => IDBRequest | void} is @returns {Promise<any>}
 */
async function islem(ad, mod, is) {
  const db = await ac();
  return new Promise((tamam, red) => {
    const t = db.transaction(ad, mod, mod === 'readwrite' ? { durability: 'strict' } : {});
    const i = is(t.objectStore(ad));
    t.oncomplete = () => tamam(i ? i.result : undefined);
    t.onerror = t.onabort = () => red(t.error ?? new Error('Kayıt yapılamadı.'));
  });
}

/** @returns {Promise<Set_[]>} */
export const tumSetler = () => islem('setler', 'readonly', d => d.getAll());

/** Ya hepsi yazılır ya hiçbiri. @param {Set_[]} liste */
export const setleriYaz = liste => islem('setler', 'readwrite', d => { for (const s of liste) d.put({ ...s, bekliyor: true }); });
/** @param {Set_} s */
export const setYaz = s => setleriYaz([s]);

/**
 * GitHub'dan gelenleri telefondakilerle birleştirir. Tek işlemdir, araya kayıt girip kaybolamaz.
 * tam: gelenler GitHub'daki her şeydir, orada olmayan set "bekliyor" olur.
 * @param {Set_[]} uzak @param {{tam?: boolean}} [secenek]
 */
export const uzaktanBirlestir = (uzak, { tam = false } = {}) => islem('setler', 'readwrite', d => {
  const oku = d.getAll();
  oku.onsuccess = () => {
    const yerel = new Map(/** @type {Set_[]} */ (oku.result).map(s => [s.id, s]));
    const gelen = new Map(uzak.map(s => [s.id, s]));
    for (const id of new Set([...gelen.keys(), ...(tam ? yerel.keys() : [])])) {
      const y = yerel.get(id), g = gelen.get(id);
      const s = birlestir(y ? [y] : [], g ? [g] : [])[0];
      d.put({ ...s, bekliyor: !(g && ayniSet(s, g)) });
    }
  };
});

/** Gönderim sırasında değişen set beklemeye devam eder. @param {{id: string, guncelleme: number}[]} liste */
export const gonderildi = liste => islem('setler', 'readwrite', d => {
  for (const { id, guncelleme } of liste) {
    const i = d.get(id);
    i.onsuccess = () => { if (i.result?.guncelleme === guncelleme) d.put({ ...i.result, bekliyor: false }); };
  }
});

/** @param {string} ad */
export const ayarOku = ad => islem('ayarlar', 'readonly', d => d.get(ad));
/** @param {string} ad @param {any} deger */
export const ayarYaz = (ad, deger) => islem('ayarlar', 'readwrite', d => { d.put(deger, ad); });
/** @param {string} ad */
export const ayarSil = ad => islem('ayarlar', 'readwrite', d => { d.delete(ad); });
