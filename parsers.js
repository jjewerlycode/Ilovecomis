/**
 * Catalog parsers for RU comic sites (best-effort via public CORS proxies)
 * External HTML changes often — parsers are defensive.
 */

const Parsers = (() => {
  const PROXIES = [
    (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    (url) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
  ];

  async function fetchText(url) {
    let lastErr;
    for (const build of PROXIES) {
      try {
        const res = await fetch(build(url), {
          signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (text && text.length > 50) return text;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Не удалось загрузить страницу (CORS/прокси)');
  }

  function absUrl(base, href) {
    try {
      return new URL(href, base).href;
    } catch {
      return href;
    }
  }

  function stripTags(html) {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseLinks(html, base, predicate) {
    const re = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const out = [];
    const seen = new Set();
    let m;
    while ((m = re.exec(html))) {
      const href = absUrl(base, m[1]);
      const title = stripTags(m[2]);
      if (!title || title.length < 2) continue;
      if (predicate && !predicate(href, title)) continue;
      if (seen.has(href)) continue;
      seen.add(href);
      out.push({ title: title.slice(0, 120), url: href });
    }
    return out;
  }

  /** com-x.life style listings */
  async function searchComX(query) {
    const q = encodeURIComponent(query || 'marvel');
    const url = `https://com-x.life/search?q=${q}`;
    const html = await fetchText(url);
    const items = parseLinks(html, 'https://com-x.life/', (href, title) => {
      return /com-x\.life/i.test(href) && !/#/.test(href) && title.length > 3 && !/вход|регистр|поиск/i.test(title);
    });
    return items.slice(0, 30).map((it, i) => ({
      id: 'comx_' + hash(it.url),
      title: it.title,
      url: it.url,
      source: 'com-x.life',
      coverEmoji: '📚',
    }));
  }

  /** unicomics — search / catalog pages */
  async function searchUnicomics(query) {
    const q = encodeURIComponent(query || 'гром');
    // try common search patterns
    const candidates = [
      `https://unicomics.ru/search?q=${q}`,
      `https://unicomics.ru/?s=${q}`,
    ];
    let html = '';
    for (const url of candidates) {
      try {
        html = await fetchText(url);
        if (html.length > 200) break;
      } catch (_) {}
    }
    if (!html) throw new Error('Unicomics недоступен через прокси');
    const items = parseLinks(html, 'https://unicomics.ru/', (href, title) => {
      return /unicomics/i.test(href) && title.length > 2 && !/войти|регистр|главная/i.test(title);
    });
    return items.slice(0, 30).map((it) => ({
      id: 'uni_' + hash(it.url),
      title: it.title,
      url: it.url,
      source: 'unicomics',
      coverEmoji: '📖',
    }));
  }

  /** Generic open catalog page */
  async function parseGeneric(listUrl) {
    const html = await fetchText(listUrl);
    const items = parseLinks(html, listUrl, (href, title) => title.length > 3);
    return items.slice(0, 40).map((it) => ({
      id: 'gen_' + hash(it.url),
      title: it.title,
      url: it.url,
      source: new URL(listUrl).hostname,
      coverEmoji: '🌐',
    }));
  }

  /**
   * Try extract direct image URLs from a chapter/reader page (for import)
   */
  async function extractImages(pageUrl) {
    const html = await fetchText(pageUrl);
    const imgs = [];
    const re = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
    let m;
    const seen = new Set();
    while ((m = re.exec(html))) {
      let src = absUrl(pageUrl, m[1]);
      if (!/\.(jpe?g|png|webp|gif)(\?|$)/i.test(src) && !/comics?|page|scan|reader|manga/i.test(src)) continue;
      if (seen.has(src)) continue;
      seen.add(src);
      imgs.push(src);
    }
    // also srcset / data-src
    const re2 = /data-src=["']([^"']+)["']/gi;
    while ((m = re2.exec(html))) {
      const src = absUrl(pageUrl, m[1]);
      if (seen.has(src)) continue;
      if (/\.(jpe?g|png|webp)/i.test(src) || /page|scan/i.test(src)) {
        seen.add(src);
        imgs.push(src);
      }
    }
    return imgs.slice(0, 80);
  }

  function hash(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
  }

  return {
    searchComX,
    searchUnicomics,
    parseGeneric,
    extractImages,
    fetchText,
  };
})();
