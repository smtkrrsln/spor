// Telefondaki kayıtlarla GitHub'daki kayıtları birleştirir. İşler tek tek, sırayla yapılır.
import { EsitlemeHatasi, hata } from './github.js';
import { ayAnahtari, birlestir, dosyaOku, dosyaYaz } from './mantik.js';

/** @typedef {import('./mantik.js').Set_} Set_ */

const DENEME = 3;

/** @param {string} metin */
function coz(metin) {
  try { return dosyaOku(metin); } catch { throw hata('bozuk'); }
}

/** @param {{depo: any, githubOlustur: (a: {repo: string, token: string}) => ReturnType<typeof import('./github.js').githubOlustur>}} bag */
export function esitleyiciOlustur({ depo, githubOlustur }) {
  /** @type {Promise<any>} */
  let kuyruk = Promise.resolve();
  /** @template T @param {() => Promise<T>} is @returns {Promise<T>} */
  const sirada = is => {
    const p = kuyruk.then(is);
    kuyruk = p.catch(() => {});
    return p;
  };

  async function baglan() {
    const repo = await depo.ayarOku('repo'), token = await depo.ayarOku('token');
    if (!repo || !token) throw hata('ayar');
    const gh = githubOlustur({ repo, token });
    await gh.erisim();
    return { repo, gh };
  }

  /** Önce hepsi okunur; biri bozuksa telefona hiçbir şey yazılmaz. @param {{repo: string, gh: any}} b */
  async function hepsiniIndir({ repo, gh }) {
    /** @type {Set_[]} */
    let uzak = [];
    for (const ay of await gh.aylar()) {
      const d = await gh.oku(ay);
      if (d) uzak = birlestir(uzak, coz(d.metin));
    }
    await depo.uzaktanBirlestir(uzak, { tam: true });
    await depo.ayarYaz('bagli', repo);
    return uzak.filter(s => !s.silindi).length;
  }

  /** @param {any} gh @param {string} ay */
  async function ayGonder(gh, ay) {
    for (let i = 1; ; i++) {
      const d = await gh.oku(ay);
      const uzak = d ? coz(d.metin) : [];
      /** @type {Set_[]} */
      const yerel = (await depo.tumSetler()).filter((/** @type {Set_} */ s) => ayAnahtari(s.tarih) === ay);
      const metin = dosyaYaz(birlestir(uzak, yerel));
      try {
        if (!d || d.metin !== metin) await gh.yaz(ay, metin, d?.sha);
      } catch (e) {
        if (e instanceof EsitlemeHatasi && e.kod === 'cakisma' && i < DENEME) continue;
        throw e;
      }
      await depo.uzaktanBirlestir(uzak);
      await depo.gonderildi(yerel.map(s => ({ id: s.id, guncelleme: s.guncelleme })));
      return;
    }
  }

  return {
    indir: () => sirada(async () => hepsiniIndir(await baglan())),
    gonder: () => sirada(async () => {
      const b = await baglan();
      if (await depo.ayarOku('bagli') !== b.repo) await hepsiniIndir(b);
      const bekleyen = (await depo.tumSetler()).filter((/** @type {Set_} */ s) => s.bekliyor);
      for (const ay of [...new Set(bekleyen.map((/** @type {Set_} */ s) => ayAnahtari(s.tarih)))].sort()) await ayGonder(b.gh, ay);
      await depo.ayarYaz('sonGonderim', Date.now());
    }),
  };
}
