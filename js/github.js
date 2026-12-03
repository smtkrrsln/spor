// GitHub ile konuşan kısım. Token sadece api.github.com adresine gider.

export class EsitlemeHatasi extends Error {
  /** @param {string} kod @param {string} mesaj */
  constructor(kod, mesaj) { super(mesaj); this.kod = kod; }
}

const MESAJ = {
  internet: 'İnternet yok. Setlerin telefonda bekliyor.',
  yetki: "Token veya repo adı geçersiz. Setlerin telefonda bekliyor.",
  yazma: "Token'ın yazma izni yok. Contents: Read and write seç. Setlerin telefonda bekliyor.",
  limit: 'GitHub çok fazla istek aldı. Biraz sonra tekrar dene.',
  acik: 'Bu repo herkese açık. Kayıtların görünmesin diye gönderilmedi. Gizli bir repo kullan.',
  bozuk: 'GitHub dosyası okunamadı, üzerine yazılmadı.',
  cakisma: 'Kayıt dosyası o sırada değişti. Tekrar dene.',
  ayar: 'Önce repo adını ve token\'ı gir.',
  sunucu: 'GitHub cevap veremedi. Setlerin telefonda bekliyor.',
};

/** @param {keyof typeof MESAJ} kod */
export const hata = kod => new EsitlemeHatasi(kod, MESAJ[kod]);

/** "https://github.com/ben/veri.git" → "ben/veri". Uygun değilse null. @param {string} metin */
export function repoDuzelt(metin) {
  const t = metin.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '');
  const e = t.match(/^[A-Za-z0-9][A-Za-z0-9-]*\/([A-Za-z0-9._-]+)$/);
  return e && !/^\.+$/.test(e[1]) ? t : null;
}

/** @param {string} metin */
function base64Yap(metin) {
  let s = '';
  for (const b of new TextEncoder().encode(metin)) s += String.fromCharCode(b);
  return btoa(s);
}

/** @param {string} b64 */
function base64Coz(b64) {
  const s = atob(b64.replace(/\s/g, ''));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0)));
}

/** @param {{repo: string, token: string, fetch?: typeof fetch}} ayar */
export function githubOlustur({ repo, token, fetch: getir = (...a) => fetch(...a) }) {
  const kok = `https://api.github.com/repos/${repo}`;

  /** @param {string} yol @param {RequestInit} [ek] */
  async function istek(yol, ek = {}) {
    let c;
    try {
      c = await getir(kok + yol, {
        ...ek,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(ek.body ? { 'Content-Type': 'application/json' } : {}) },
      });
    } catch { throw hata('internet'); }
    if (c.status === 429 || (c.status === 403 && (c.headers.get('x-ratelimit-remaining') === '0' || c.headers.get('retry-after')))) throw hata('limit');
    if (c.status >= 500) throw hata('sunucu');
    return c;
  }

  /** @param {Response} c */
  async function govde(c) {
    try { return await c.json(); } catch { throw hata('internet'); }
  }

  return {
    async erisim() {
      const c = await istek('');
      if (!c.ok) throw hata('yetki');
      if ((await govde(c)).private !== true) throw hata('acik');
    },
    /** Kayıt bulunan aylar. @returns {Promise<string[]>} */
    async aylar() {
      const c = await istek('/contents/kayitlar');
      if (c.status === 404) return [];
      if (!c.ok) throw hata('yetki');
      const v = await govde(c);
      if (!Array.isArray(v)) throw hata('bozuk');
      return v.map(d => /^(\d{4}-\d{2})\.json$/.exec(d.name)?.[1] ?? '').filter(Boolean);
    },
    /** @param {string} ay @returns {Promise<{metin: string, sha: string} | null>} */
    async oku(ay) {
      const c = await istek(`/contents/kayitlar/${ay}.json`);
      if (c.status === 404) return null;
      if (!c.ok) throw hata('yetki');
      const v = await govde(c);
      if (v.encoding !== 'base64') throw hata('bozuk');
      try { return { metin: base64Coz(v.content), sha: v.sha }; } catch { throw hata('bozuk'); }
    },
    /** @param {string} ay @param {string} metin @param {string} [sha] */
    async yaz(ay, metin, sha) {
      const c = await istek(`/contents/kayitlar/${ay}.json`, {
        method: 'PUT',
        body: JSON.stringify({ message: `${ay} kayıtları`, content: base64Yap(metin), ...(sha ? { sha } : {}) }),
      });
      if (c.status === 409 || c.status === 422) throw hata('cakisma');
      if (c.status === 401) throw hata('yetki');
      if (c.status === 403 || c.status === 404) throw hata('yazma');
      if (!c.ok) throw hata('sunucu');
    },
  };
}
