/**
 * Simple sync:
 * 1) Export full package (meta + optional small covers) as JSON file
 * 2) Optional remote: POST/GET to user-defined Sync URL (e.g. personal worker)
 * 3) Device id for conflict-friendly timestamps
 */

const Sync = (() => {
  function deviceId() {
    let id = localStorage.getItem('cf_device_id');
    if (!id) {
      id = 'dev_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem('cf_device_id', id);
    }
    return id;
  }

  function buildPackage() {
    return {
      version: 3,
      kind: 'comicflip-sync',
      deviceId: deviceId(),
      exportedAt: new Date().toISOString(),
      comics: Storage.getComics(),
      shelves: Storage.getShelves(),
      recent: Storage.getRecent(),
      settings: (() => {
        const s = { ...Storage.getSettings() };
        // never put API keys into remote sync by default
        delete s.aiKey;
        return s;
      })(),
    };
  }

  function downloadPackage() {
    const data = buildPackage();
    // include api key only in local file export if user wants — keep in full export via Storage.exportAll
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `comicflip-sync-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    return data;
  }

  function mergePackage(data, { overwriteSettings = false } = {}) {
    if (!data || (data.version !== 2 && data.version !== 3 && data.kind !== 'comicflip-sync')) {
      // allow version 2 exportAll shape
      if (!data.comics) throw new Error('Неверный файл синхронизации');
    }
    const localComics = Storage.getComics();
    const byId = new Map(localComics.map(c => [c.id, c]));
    (data.comics || []).forEach((c) => {
      const prev = byId.get(c.id);
      if (!prev) {
        byId.set(c.id, c);
        return;
      }
      // newer progress wins
      const pt = prev.progress?.updatedAt || prev.createdAt || 0;
      const ct = c.progress?.updatedAt || c.createdAt || 0;
      if (ct >= pt) {
        byId.set(c.id, {
          ...prev,
          ...c,
          // keep local cover if remote has none
          coverDataUrl: c.coverDataUrl || prev.coverDataUrl,
        });
      }
    });
    Storage.saveComics([...byId.values()]);

    if (data.shelves) {
      const shelves = Storage.getShelves();
      const sm = new Map(shelves.map(s => [s.id, s]));
      data.shelves.forEach(s => {
        if (!sm.has(s.id)) sm.set(s.id, s);
        else {
          const cur = sm.get(s.id);
          const ids = new Set([...(cur.comicIds || []), ...(s.comicIds || [])]);
          sm.set(s.id, { ...cur, ...s, comicIds: [...ids] });
        }
      });
      Storage.saveShelves([...sm.values()]);
    }

    if (data.recent) {
      const map = new Map();
      [...data.recent, ...Storage.getRecent()].forEach(r => {
        if (!map.has(r.id) || (r.at || 0) > (map.get(r.id).at || 0)) map.set(r.id, r);
      });
      const merged = [...map.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 80);
      localStorage.setItem('cf_recent', JSON.stringify(merged));
    }

    if (overwriteSettings && data.settings) {
      const cur = Storage.getSettings();
      Storage.saveSettings({ ...data.settings, aiKey: cur.aiKey });
    }
  }

  async function pushRemote() {
    const s = Storage.getSettings();
    const url = (s.syncUrl || '').trim();
    if (!url) throw new Error('Укажи Sync URL в настройках');
    const body = buildPackage();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(s.syncToken ? { Authorization: 'Bearer ' + s.syncToken } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Sync push HTTP ' + res.status);
    return true;
  }

  async function pullRemote() {
    const s = Storage.getSettings();
    const url = (s.syncUrl || '').trim();
    if (!url) throw new Error('Укажи Sync URL в настройках');
    const res = await fetch(url, {
      headers: s.syncToken ? { Authorization: 'Bearer ' + s.syncToken } : {},
    });
    if (!res.ok) throw new Error('Sync pull HTTP ' + res.status);
    const data = await res.json();
    mergePackage(data, { overwriteSettings: false });
    return data;
  }

  return {
    deviceId,
    buildPackage,
    downloadPackage,
    mergePackage,
    pushRemote,
    pullRemote,
  };
})();
