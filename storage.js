/**
 * ComicFlip — LocalStorage metadata
 * Бинарники (PDF / страницы) — в IndexedDB (db.js)
 */

const Storage = (() => {
  const KEYS = {
    comics: 'cf_comics',
    shelves: 'cf_shelves',
    recent: 'cf_recent',
    settings: 'cf_settings',
    tips: 'cf_tips_seen',
  };

  const defaultSettings = {
    theme: 'dark',
    themePreset: 'crimson',
    accent: '#ef4444',
    bg: '#09090b',
    newYear: false,
    coverStyle: 'shadow',
    radius: 'md',
    aiProvider: 'openai',
    aiKey: '',
    aiBase: 'https://api.openai.com/v1',
    aiModel: 'gpt-4o-mini',
    aiPrefetch: true,
    defaultMode: 'page',
    saveProgress: true,
    keepAwake: true,
    showPageNumber: true,
    readingBrightness: 1,
    ocrLang: 'eng+rus',
    smartPanels: true,
    syncUrl: '',
    syncToken: '',
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getComics() {
    return load(KEYS.comics, []);
  }

  function saveComics(list) {
    const clean = list.map(c => {
      const { pdfData, pages, ...rest } = c;
      return rest;
    });
    save(KEYS.comics, clean);
  }

  function upsertComic(comic) {
    const list = getComics();
    const { pdfData, pages, ...meta } = comic;
    const idx = list.findIndex(c => c.id === meta.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...meta };
    else list.unshift(meta);
    saveComics(list);
    return meta;
  }

  function getComic(id) {
    return getComics().find(c => c.id === id) || null;
  }

  async function deleteComic(id) {
    saveComics(getComics().filter(c => c.id !== id));
    const shelves = getShelves().map(s => ({
      ...s,
      comicIds: s.comicIds.filter(cid => cid !== id),
    }));
    saveShelves(shelves);
    saveRecent(getRecent().filter(r => r.id !== id));
    if (window.CFDB) await CFDB.deleteComicFiles(id);
  }

  function toggleFavorite(id) {
    const comic = getComic(id);
    if (!comic) return false;
    comic.favorite = !comic.favorite;
    upsertComic(comic);
    return comic.favorite;
  }

  function setProgress(id, page, total) {
    const comic = getComic(id);
    if (!comic) return;
    comic.progress = { page, total, updatedAt: Date.now() };
    upsertComic(comic);
    touchRecent(id);
  }

  function getRecent() {
    return load(KEYS.recent, []);
  }

  function saveRecent(list) {
    save(KEYS.recent, list.slice(0, 80));
  }

  function touchRecent(id) {
    let list = getRecent().filter(r => r.id !== id);
    list.unshift({ id, at: Date.now() });
    saveRecent(list);
  }

  function getShelves() {
    return load(KEYS.shelves, []);
  }

  function saveShelves(list) {
    save(KEYS.shelves, list);
  }

  function createShelf({ title, description = '', comicIds = [] }) {
    const shelf = {
      id: 'shelf_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      description,
      comicIds,
      createdAt: Date.now(),
    };
    const list = getShelves();
    list.unshift(shelf);
    saveShelves(list);
    return shelf;
  }

  function updateShelf(id, patch) {
    const list = getShelves();
    const idx = list.findIndex(s => s.id === id);
    if (idx < 0) return null;
    list[idx] = { ...list[idx], ...patch };
    saveShelves(list);
    return list[idx];
  }

  function deleteShelf(id) {
    saveShelves(getShelves().filter(s => s.id !== id));
  }

  function addComicToShelf(shelfId, comicId) {
    const shelf = getShelves().find(s => s.id === shelfId);
    if (!shelf) return;
    if (!shelf.comicIds.includes(comicId)) {
      shelf.comicIds.push(comicId);
      updateShelf(shelfId, { comicIds: shelf.comicIds });
    }
  }

  function removeComicFromShelf(shelfId, comicId) {
    const shelf = getShelves().find(s => s.id === shelfId);
    if (!shelf) return;
    updateShelf(shelfId, {
      comicIds: shelf.comicIds.filter(id => id !== comicId),
    });
  }

  function getSettings() {
    return { ...defaultSettings, ...load(KEYS.settings, {}) };
  }

  function saveSettings(patch) {
    const next = { ...getSettings(), ...patch };
    save(KEYS.settings, next);
    return next;
  }

  function exportAll() {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      comics: getComics(),
      shelves: getShelves(),
      recent: getRecent(),
      settings: getSettings(),
      note: 'PDF и страницы лежат в IndexedDB и в этот JSON не входят.',
    };
  }

  function importAll(data) {
    if (!data || (data.version !== 1 && data.version !== 2)) {
      throw new Error('Неверный формат');
    }
    if (data.comics) saveComics(data.comics);
    if (data.shelves) saveShelves(data.shelves);
    if (data.recent) saveRecent(data.recent);
    if (data.settings) saveSettings(data.settings);
  }

  async function clearAll() {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
    try {
      const db = await CFDB.open();
      db.transaction('files', 'readwrite').objectStore('files').clear();
      db.transaction('pages', 'readwrite').objectStore('pages').clear();
    } catch (_) {}
  }

  function seedIfEmpty() {
    if (getComics().length > 0) return;
    const demo = [
      {
        id: 'demo_1',
        title: 'Демо: Первый выпуск',
        description: 'Импортируй PDF, CBZ или картинки — файлы сохранятся в IndexedDB на устройстве.',
        coverEmoji: '🦸',
        favorite: true,
        source: 'demo',
        storage: 'none',
        pageCount: 12,
        progress: { page: 1, total: 12, updatedAt: Date.now() },
        createdAt: Date.now(),
      },
      {
        id: 'demo_2',
        title: 'Город теней #1',
        description: 'Демо для полок и избранного.',
        coverEmoji: '🌃',
        favorite: false,
        source: 'demo',
        storage: 'none',
        pageCount: 24,
        progress: { page: 3, total: 24, updatedAt: Date.now() - 86400000 },
        createdAt: Date.now() - 100000,
      },
    ];
    saveComics(demo);
    createShelf({
      title: 'Любимое',
      description: 'Комиксы, к которым возвращаюсь',
      comicIds: ['demo_1'],
    });
    touchRecent('demo_1');
  }

  function tipsSeen() {
    return load(KEYS.tips, false);
  }

  function setTipsSeen() {
    save(KEYS.tips, true);
  }

  return {
    getComics,
    saveComics,
    upsertComic,
    getComic,
    deleteComic,
    toggleFavorite,
    setProgress,
    getRecent,
    touchRecent,
    getShelves,
    createShelf,
    updateShelf,
    deleteShelf,
    addComicToShelf,
    removeComicFromShelf,
    getSettings,
    saveSettings,
    exportAll,
    importAll,
    clearAll,
    seedIfEmpty,
    tipsSeen,
    setTipsSeen,
  };
})();
