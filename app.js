/**
 * ComicFlip — shop UI + solid import/read for iPhone
 */
const App = (() => {
  const PRESETS = [
    { id: 'crimson', name: 'Crimson', desc: 'Классика', p1: '#ef4444', p2: '#f97316', light: false },
    { id: 'midnight', name: 'Midnight', desc: 'Синяя ночь', p1: '#60a5fa', p2: '#818cf8', light: false },
    { id: 'forest', name: 'Forest', desc: 'Изумруд', p1: '#34d399', p2: '#10b981', light: false },
    { id: 'gold', name: 'Gold', desc: 'Тёплое золото', p1: '#eab308', p2: '#f59e0b', light: false },
    { id: 'violet', name: 'Violet', desc: 'Неон-фиолет', p1: '#a78bfa', p2: '#c084fc', light: false },
    { id: 'ocean', name: 'Ocean', desc: 'Бирюза', p1: '#22d3ee', p2: '#2dd4bf', light: false },
    { id: 'paper', name: 'Paper', desc: 'Светлая бумага', p1: '#b45309', p2: '#c2410c', light: true },
    { id: 'neon', name: 'Neon', desc: 'Кибер', p1: '#f0abfc', p2: '#22d3ee', light: false },
  ];

  function applyTheme() {
    const s = Storage.getSettings();
    const preset = s.themePreset || 'crimson';
    const presetMeta = PRESETS.find(p => p.id === preset);
    const isLight = preset === 'paper' || s.theme === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    document.documentElement.setAttribute('data-preset', preset);
    document.documentElement.setAttribute('data-radius', s.radius || 'md');
    document.documentElement.setAttribute('data-cover', s.coverStyle || 'shadow');
    if (s.accent) {
      document.documentElement.style.setProperty('--accent', s.accent);
    } else {
      document.documentElement.style.removeProperty('--accent');
    }
    const ac = document.getElementById('accent-color');
    if (ac) ac.value = s.accent || (presetMeta ? presetMeta.p1 : '#ef4444');
    document.querySelectorAll('#radius-seg button').forEach(b => {
      b.classList.toggle('on', b.dataset.radius === (s.radius || 'md'));
    });
    document.querySelectorAll('#cover-seg button').forEach(b => {
      b.classList.toggle('on', b.dataset.cover === (s.coverStyle || 'shadow'));
    });
    const ny = document.getElementById('new-year');
    if (ny) ny.checked = !!s.newYear;
    applyNewYear(!!s.newYear);
    renderPresetGrid();
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isLight ? '#f3efe6' : '#09090b');
  }

  function renderPresetGrid() {
    const grid = document.getElementById('preset-grid');
    if (!grid) return;
    const cur = Storage.getSettings().themePreset || 'crimson';
    grid.innerHTML = PRESETS.map(p => (
      '<button type="button" class="preset-card' + (p.id === cur ? ' on' : '') + '" data-preset="' + p.id + '">' +
        '<div class="preset-swatch" style="--p1:' + p.p1 + ';--p2:' + p.p2 + '"></div>' +
        '<strong>' + p.name + '</strong><span>' + p.desc + '</span></button>'
    )).join('');
    grid.querySelectorAll('.preset-card').forEach(btn => {
      btn.onclick = () => {
        const meta = PRESETS.find(x => x.id === btn.dataset.preset);
        Storage.saveSettings({
          themePreset: btn.dataset.preset,
          theme: meta && meta.light ? 'light' : 'dark',
          accent: meta ? meta.p1 : '#ef4444',
        });
        applyTheme();
      };
    });
  }

  function applyNewYear(on) {
    document.body.classList.toggle('ny-on', on);
    const root = document.getElementById('ny-root');
    if (!root) return;
    if (!on) {
      root.classList.add('hidden');
      root.innerHTML = '';
      return;
    }
    root.classList.remove('hidden');
    if (root.dataset.ready === '1') return;
    let html = '<div class="ny-garland"></div><div class="ny-badge">Happy New Year</div>';
    for (let i = 0; i < 28; i++) {
      const left = Math.random() * 100;
      const delay = Math.random() * 8;
      const dur = 7 + Math.random() * 8;
      const size = 10 + Math.random() * 14;
      const glyphs = ['❄', '✦', '❅', '·'];
      const g = glyphs[i % glyphs.length];
      html += '<span class="ny-flake" style="left:' + left + '%;font-size:' + size +
        'px;animation-delay:' + delay + 's;animation-duration:' + dur + 's">' + g + '</span>';
    }
    root.innerHTML = html;
    root.dataset.ready = '1';
  }

  function showView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + name)?.classList.add('active');
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('on', b.dataset.view === name));
    document.getElementById('fab-import')?.classList.toggle('hidden', name === 'settings');
    if (name === 'home') renderHome();
    if (name === 'shelf') renderShelf();
    if (name === 'favorites') renderFavorites();
    if (name === 'recent') renderRecent();
    if (name === 'settings') fillSettings();
  }

  function esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function coverHTML(c) {
    const prog = c.progress;
    const pct = prog?.total ? Math.round((prog.page / prog.total) * 100) : 0;
    const art = c.coverDataUrl
      ? '<img src="' + c.coverDataUrl + '" alt="" loading="lazy" />'
      : '<div class="placeholder">' + (c.coverEmoji || '📖') + '</div>';
    return (
      '<div class="cover-card" data-id="' + c.id + '">' +
        '<div class="cover-art">' + art +
          (prog ? '<div class="cover-progress"><i style="width:' + pct + '%"></i></div>' : '') +
          '<button type="button" class="fav-dot" data-fav="' + c.id + '">' + (c.favorite ? '★' : '☆') + '</button>' +
        '</div>' +
        '<div class="cover-info">' +
          '<p class="cover-title">' + esc(c.title) + '</p>' +
          '<p class="cover-meta">' + (prog ? prog.page + '/' + prog.total : (c.pageCount ? c.pageCount + ' стр.' : '')) + '</p>' +
        '</div>' +
      '</div>'
    );
  }

  function rowHTML(c) {
    const prog = c.progress;
    const art = c.coverDataUrl
      ? '<img src="' + c.coverDataUrl + '" alt="" />'
      : (c.coverEmoji || '📖');
    return (
      '<div class="list-row" data-id="' + c.id + '">' +
        '<div class="list-thumb">' + art + '</div>' +
        '<div class="list-body"><h4>' + esc(c.title) + '</h4>' +
        '<p>' + (prog ? 'Стр. ' + prog.page + ' из ' + prog.total : 'Не начато') + '</p></div>' +
      '</div>'
    );
  }

  function bindCovers(root) {
    root.querySelectorAll('.cover-card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('[data-fav]')) return;
        openMenu(card.dataset.id);
      };
    });
    root.querySelectorAll('[data-fav]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        Storage.toggleFavorite(btn.dataset.fav);
        refreshAll();
      };
    });
  }

  function renderHome() {
    const comics = Storage.getComics();
    const recent = Storage.getRecent().map(r => comics.find(c => c.id === r.id)).filter(Boolean).slice(0, 12);
    const favs = comics.filter(c => c.favorite).slice(0, 12);
    const shelves = Storage.getShelves();

    const re = document.getElementById('home-recent');
    re.innerHTML = recent.length ? recent.map(coverHTML).join('') :
      '<p class="cover-meta" style="padding:8px 0">Открой комикс — он появится здесь</p>';
    bindCovers(re);

    const fe = document.getElementById('home-favorites');
    fe.innerHTML = favs.length ? favs.map(coverHTML).join('') :
      '<p class="cover-meta" style="padding:8px 0">Отметь звёздой на обложке</p>';
    bindCovers(fe);

    const se = document.getElementById('home-shelves');
    se.innerHTML = shelves.length ? shelves.map(s =>
      '<div class="shelf-item" data-shelf="' + s.id + '"><h4>' + esc(s.title) + '</h4>' +
      '<p>' + esc(s.description || (s.comicIds.length + ' комиксов')) + '</p></div>'
    ).join('') : '<p class="cover-meta">Создай полку кнопкой выше</p>';
    se.querySelectorAll('.shelf-item').forEach(el => {
      el.onclick = () => openShelf(el.dataset.shelf);
    });
  }

  function renderShelf() {
    const q = (document.getElementById('shelf-search')?.value || '').toLowerCase();
    const sort = document.getElementById('shelf-sort')?.value || 'recent';
    let list = Storage.getComics().filter(c => !q || c.title.toLowerCase().includes(q));
    if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    else if (sort === 'progress') {
      list.sort((a, b) => {
        const pa = a.progress ? a.progress.page / (a.progress.total || 1) : 0;
        const pb = b.progress ? b.progress.page / (b.progress.total || 1) : 0;
        return pb - pa;
      });
    } else {
      list.sort((a, b) => (b.progress?.updatedAt || b.createdAt || 0) - (a.progress?.updatedAt || a.createdAt || 0));
    }
    const grid = document.getElementById('shelf-list');
    const empty = document.getElementById('shelf-empty');
    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map(coverHTML).join('');
      bindCovers(grid);
    }
  }

  function renderFavorites() {
    const list = Storage.getComics().filter(c => c.favorite);
    const grid = document.getElementById('favorites-list');
    const empty = document.getElementById('favorites-empty');
    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map(coverHTML).join('');
      bindCovers(grid);
    }
  }

  function renderRecent() {
    const comics = Storage.getComics();
    const list = Storage.getRecent().map(r => comics.find(c => c.id === r.id)).filter(Boolean);
    const el = document.getElementById('recent-list');
    const empty = document.getElementById('recent-empty');
    if (!list.length) {
      el.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      el.innerHTML = list.map(rowHTML).join('');
      el.querySelectorAll('.list-row').forEach(row => {
        row.onclick = () => openComic(row.dataset.id);
      });
    }
  }

  function openComic(id) {
    const c = Storage.getComic(id);
    if (!c) return;
    Storage.touchRecent(id);
    Reader.open(c);
  }

  function openMenu(id) {
    const c = Storage.getComic(id);
    if (!c) return;
    openModal(
      '<h3>' + esc(c.title) + '</h3>' +
      '<p class="sub">' + esc(c.description || (c.pageCount || '?') + ' стр. · ' + (c.source || c.storage || 'локально')) +
      (c.progress ? ' · стр. ' + c.progress.page + '/' + c.progress.total : '') + '</p>' +
      '<button class="btn btn-primary btn-block" type="button" id="m-read">Читать</button>' +
      '<button class="btn btn-secondary btn-block" type="button" id="m-edit" style="margin-top:8px">Редактировать</button>' +
      '<button class="btn btn-secondary btn-block" type="button" id="m-shelf" style="margin-top:8px">На полку</button>' +
      '<button class="btn btn-secondary btn-block" type="button" id="m-fav" style="margin-top:8px">' + (c.favorite ? 'Убрать из избранного' : 'В избранное') + '</button>' +
      '<button class="btn btn-danger btn-block" type="button" id="m-del" style="margin-top:8px">Удалить</button>' +
      '<button class="btn btn-ghost btn-block" type="button" id="m-close" style="margin-top:10px">Закрыть</button>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-read').onclick = () => { closeModal(); openComic(id); };
    document.getElementById('m-fav').onclick = () => { Storage.toggleFavorite(id); closeModal(); refreshAll(); };
    document.getElementById('m-del').onclick = async () => {
      if (!confirm('Удалить комикс с устройства?')) return;
      await Storage.deleteComic(id);
      closeModal();
      refreshAll();
      Reader.toast('Удалено');
    };
    document.getElementById('m-edit').onclick = () => { closeModal(); editComic(id); };
    document.getElementById('m-shelf').onclick = () => { closeModal(); addToShelf(id); };
  }

  function editComic(id) {
    const c = Storage.getComic(id);
    openModal(
      '<h3>Редактировать</h3>' +
      '<div class="field"><label>Название</label><input type="text" id="ed-title" value="' + esc(c.title) + '" /></div>' +
      '<div class="field"><label>Описание</label><textarea id="ed-desc">' + esc(c.description || '') + '</textarea></div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-ghost" type="button" id="m-close">Отмена</button>' +
        '<button class="btn btn-primary" type="button" id="m-ok">Сохранить</button>' +
      '</div>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-ok').onclick = () => {
      const title = document.getElementById('ed-title').value.trim();
      if (!title) return;
      Storage.upsertComic({ ...c, title, description: document.getElementById('ed-desc').value.trim() });
      closeModal();
      refreshAll();
    };
  }

  function addToShelf(comicId) {
    const shelves = Storage.getShelves();
    if (!shelves.length) {
      Reader.toast('Сначала создай полку');
      newShelf();
      return;
    }
    openModal(
      '<h3>На полку</h3>' +
      shelves.map(s =>
        '<button class="btn btn-secondary btn-block shelf-pick" type="button" data-sid="' + s.id + '" style="margin-top:8px;text-align:left">' +
        '<strong>' + esc(s.title) + '</strong></button>'
      ).join('') +
      '<button class="btn btn-ghost btn-block" type="button" id="m-close" style="margin-top:12px">Закрыть</button>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.querySelectorAll('.shelf-pick').forEach(btn => {
      btn.onclick = () => {
        Storage.addComicToShelf(btn.dataset.sid, comicId);
        closeModal();
        refreshAll();
        Reader.toast('Добавлено');
      };
    });
  }

  function newShelf() {
    openModal(
      '<h3>Новая полка</h3>' +
      '<div class="field"><label>Название</label><input type="text" id="sh-title" placeholder="Например: Marvel" /></div>' +
      '<div class="field"><label>Описание</label><textarea id="sh-desc" placeholder="Необязательно"></textarea></div>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-ghost" type="button" id="m-close">Отмена</button>' +
        '<button class="btn btn-primary" type="button" id="m-ok">Создать</button>' +
      '</div>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-ok').onclick = () => {
      const title = document.getElementById('sh-title').value.trim();
      if (!title) return;
      Storage.createShelf({ title, description: document.getElementById('sh-desc').value.trim() });
      closeModal();
      refreshAll();
    };
  }

  function openShelf(id) {
    const shelf = Storage.getShelves().find(s => s.id === id);
    if (!shelf) return;
    const comics = Storage.getComics().filter(c => shelf.comicIds.includes(c.id));
    openModal(
      '<h3>' + esc(shelf.title) + '</h3>' +
      '<p class="sub">' + esc(shelf.description || '') + '</p>' +
      '<div class="cover-grid" id="shelf-modal-grid">' +
        (comics.length ? comics.map(coverHTML).join('') : '<p class="sub">Пусто</p>') +
      '</div>' +
      '<button class="btn btn-danger btn-block" type="button" id="m-del" style="margin-top:12px">Удалить полку</button>' +
      '<button class="btn btn-ghost btn-block" type="button" id="m-close" style="margin-top:8px">Закрыть</button>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-del').onclick = () => {
      Storage.deleteShelf(id);
      closeModal();
      refreshAll();
    };
    const g = document.getElementById('shelf-modal-grid');
    if (g) bindCovers(g);
  }

  /* ——— Import ——— */
  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    Reader.toast('Импорт…');
    const images = [];
    for (const file of files) {
      const name = (file.name || '').toLowerCase();
      try {
        if (file.type === 'application/pdf' || name.endsWith('.pdf')) await importPdf(file);
        else if (name.endsWith('.cbr') || name.endsWith('.rar') || (file.type || '').includes('rar')) await importCbr(file);
        else if (name.endsWith('.cbz') || name.endsWith('.zip') || file.type === 'application/zip') await importCbz(file);
        else if ((file.type || '').startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(name)) images.push(file);
      } catch (e) {
        console.error(e);
        Reader.toast('Ошибка: ' + (e.message || file.name));
      }
    }
    if (images.length) {
      try { await importImages(images); } catch (e) { Reader.toast(e.message || 'Ошибка картинок'); }
    }
    refreshAll();
    showView('shelf');
  }

  async function importPdf(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const id = 'pdf_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js не загрузился — нужен интернет при первом открытии');

    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const total = pdf.numPages;
    let coverDataUrl = '';
    try {
      const page = await pdf.getPage(1);
      const vp = page.getViewport({ scale: 0.35 });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      coverDataUrl = c.toDataURL('image/jpeg', 0.72);
    } catch (_) {}

    await CFDB.putFile(id, blob, { name: file.name });
    Storage.upsertComic({
      id,
      title: file.name.replace(/\.pdf$/i, ''),
      description: '',
      coverDataUrl,
      favorite: false,
      source: 'pdf',
      storage: 'pdf',
      pageCount: total,
      progress: { page: 1, total, updatedAt: Date.now() },
      createdAt: Date.now(),
    });
    Reader.toast('Готово: ' + total + ' стр.');
  }

  async function importImages(files) {
    files = files.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const id = 'img_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    let coverDataUrl = '';
    for (let i = 0; i < files.length; i++) {
      await CFDB.putPage(id, i, files[i]);
      if (i === 0) coverDataUrl = await thumb(files[i]);
    }
    Storage.upsertComic({
      id,
      title: files[0].name.replace(/\.[^.]+$/, '') || 'Комикс',
      coverDataUrl,
      favorite: false,
      source: 'images',
      storage: 'images',
      pageCount: files.length,
      progress: { page: 1, total: files.length, updatedAt: Date.now() },
      createdAt: Date.now(),
    });
    Reader.toast('Готово: ' + files.length + ' стр.');
  }

  async function importCbz(file) {
    if (typeof JSZip === 'undefined') throw new Error('JSZip не загрузился');
    Reader.toast('Распаковка…');
    const zip = await JSZip.loadAsync(file);
    const names = Object.keys(zip.files)
      .filter(n => !zip.files[n].dir && /\.(jpe?g|png|webp|gif)$/i.test(n))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!names.length) throw new Error('В архиве нет картинок');
    const id = 'cbz_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    let coverDataUrl = '';
    for (let i = 0; i < names.length; i++) {
      const blob = await zip.files[names[i]].async('blob');
      await CFDB.putPage(id, i, blob);
      if (i === 0) coverDataUrl = await thumb(blob);
    }
    Storage.upsertComic({
      id,
      title: file.name.replace(/\.(cbz|zip)$/i, ''),
      coverDataUrl,
      favorite: false,
      source: 'cbz',
      storage: 'images',
      pageCount: names.length,
      progress: { page: 1, total: names.length, updatedAt: Date.now() },
      createdAt: Date.now(),
    });
    Reader.toast('CBZ: ' + names.length + ' стр.');
  }

  async function ensureLibarchive() {
    if (window.__cfArchiveReady) return true;
    // libarchive.js (RAR/CBR) via CDN
    await new Promise((resolve, reject) => {
      if (window.Archive) { resolve(); return; }
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/libarchive.js@1.3.0/dist/libarchive.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Не удалось загрузить libarchive.js'));
      document.head.appendChild(s);
    });
    if (window.Archive && Archive.init) {
      Archive.init({
        workerUrl: 'https://cdn.jsdelivr.net/npm/libarchive.js@1.3.0/dist/worker-bundle.js',
      });
    }
    window.__cfArchiveReady = true;
    return true;
  }

  async function importCbr(file) {
    Reader.toast('Читаю CBR…');
    try {
      await ensureLibarchive();
    } catch (e) {
      throw new Error('CBR: нет модуля распаковки. Попробуй CBZ/PDF');
    }
    if (!window.Archive) throw new Error('CBR: Archive API недоступен');

    const archive = await Archive.open(file);
    let filesObj = {};
    try {
      filesObj = await archive.getFilesObject();
    } catch (_) {
      // older API
      try {
        filesObj = await archive.extractFiles();
      } catch (e2) {
        throw new Error('Не удалось открыть CBR/RAR');
      }
    }

    // Normalize to list of {name, file/blob}
    const entries = [];
    const walk = async (obj, prefix) => {
      for (const key of Object.keys(obj || {})) {
        const val = obj[key];
        const path = prefix ? prefix + '/' + key : key;
        if (val instanceof Blob || val instanceof File) {
          entries.push({ name: path, blob: val });
        } else if (val && typeof val === 'object' && val.file) {
          // some versions return {file: File}
          const f = await val.file;
          entries.push({ name: path, blob: f });
        } else if (val && typeof val === 'object') {
          await walk(val, path);
        }
      }
    };
    await walk(filesObj, '');

    // If still empty, try extractFiles flat
    if (!entries.length && typeof archive.extractFiles === 'function') {
      const extracted = await archive.extractFiles();
      await walk(extracted, '');
    }

    const images = entries
      .filter(e => /\.(jpe?g|png|webp|gif)$/i.test(e.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (!images.length) throw new Error('В CBR нет картинок');

    const id = 'cbr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    let coverDataUrl = '';
    for (let i = 0; i < images.length; i++) {
      await CFDB.putPage(id, i, images[i].blob);
      if (i === 0) coverDataUrl = await thumb(images[i].blob);
    }
    Storage.upsertComic({
      id,
      title: file.name.replace(/\.(cbr|rar)$/i, ''),
      coverDataUrl,
      favorite: false,
      source: 'cbr',
      storage: 'images',
      pageCount: images.length,
      progress: { page: 1, total: images.length, updatedAt: Date.now() },
      createdAt: Date.now(),
    });
    Reader.toast('CBR: ' + images.length + ' стр.');
  }

  function thumb(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = 0.35;
        c.width = Math.max(1, img.width * scale);
        c.height = Math.max(1, img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  function openModal(html) {
    document.getElementById('modal-content').innerHTML = html;
    document.getElementById('modal-root').classList.remove('hidden');
  }
  function closeModal() {
    document.getElementById('modal-root').classList.add('hidden');
  }

  function fillSettings() {
    const s = Storage.getSettings();
    applyTheme();
    const sp = document.getElementById('save-progress');
    if (sp) sp.checked = s.saveProgress !== false;
    const ka = document.getElementById('keep-awake');
    if (ka) ka.checked = s.keepAwake !== false;
    const br = document.getElementById('reading-brightness');
    if (br) br.value = s.readingBrightness || 1;
    const key = document.getElementById('ai-key');
    if (key) key.value = s.aiKey || '';
    const base = document.getElementById('ai-base');
    if (base) base.value = s.aiBase || 'https://api.openai.com/v1';
    const model = document.getElementById('ai-model');
    if (model) model.value = s.aiModel || 'gpt-4o-mini';
    updateStorageInfo();
  }

  async function updateStorageInfo() {
    const el = document.getElementById('storage-info');
    if (!el || !window.CFDB) return;
    try {
      const est = await CFDB.estimateUsage();
      el.textContent = 'На устройстве ~' + ((est.usage || 0) / 1048576).toFixed(1) + ' МБ';
    } catch (_) { el.textContent = ''; }
  }

  function saveSettings() {
    Storage.saveSettings({
      saveProgress: document.getElementById('save-progress')?.checked !== false,
      keepAwake: document.getElementById('keep-awake')?.checked !== false,
      readingBrightness: parseFloat(document.getElementById('reading-brightness')?.value || '1') || 1,
      aiKey: document.getElementById('ai-key')?.value.trim() || '',
      aiBase: document.getElementById('ai-base')?.value.trim() || 'https://api.openai.com/v1',
      aiModel: document.getElementById('ai-model')?.value.trim() || 'gpt-4o-mini',
    });
    Reader.applyBrightness();
  }

  function refreshAll() {
    renderHome();
    if (document.getElementById('view-shelf')?.classList.contains('active')) renderShelf();
    if (document.getElementById('view-favorites')?.classList.contains('active')) renderFavorites();
    if (document.getElementById('view-recent')?.classList.contains('active')) renderRecent();
  }

  function init() {
    try {
      if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
    } catch (_) {}

    Storage.seedIfEmpty();
    applyTheme();
    showView('home');

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => showView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => showView(btn.dataset.goto));
    });

    document.getElementById('btn-settings').onclick = () => showView('settings');
    document.getElementById('btn-theme').onclick = () => {
      const s = Storage.getSettings();
      const ids = PRESETS.map(p => p.id);
      const i = Math.max(0, ids.indexOf(s.themePreset || 'crimson'));
      const next = PRESETS[(i + 1) % PRESETS.length];
      Storage.saveSettings({
        themePreset: next.id,
        theme: next.light ? 'light' : 'dark',
        accent: next.p1,
      });
      applyTheme();
      Reader.toast('Стиль: ' + next.name);
    };

    const pick = () => document.getElementById('file-import').click();
    document.getElementById('qa-import').onclick = pick;
    document.getElementById('fab-import').onclick = pick;
    document.getElementById('empty-import').onclick = pick;
    document.getElementById('qa-shelf-new').onclick = newShelf;

    document.getElementById('file-import').onchange = (e) => {
      handleFiles(e.target.files);
      e.target.value = '';
    };

    document.getElementById('shelf-search').oninput = () => renderShelf();
    document.getElementById('shelf-sort').onchange = () => renderShelf();

    document.querySelectorAll('#radius-seg button').forEach(btn => {
      btn.onclick = () => {
        Storage.saveSettings({ radius: btn.dataset.radius });
        applyTheme();
      };
    });
    document.querySelectorAll('#cover-seg button').forEach(btn => {
      btn.onclick = () => {
        Storage.saveSettings({ coverStyle: btn.dataset.cover });
        applyTheme();
      };
    });
    document.getElementById('accent-color').oninput = (e) => {
      Storage.saveSettings({ accent: e.target.value });
      applyTheme();
    };
    const nyEl = document.getElementById('new-year');
    if (nyEl) {
      nyEl.onchange = () => {
        const root = document.getElementById('ny-root');
        if (root) root.dataset.ready = '';
        Storage.saveSettings({ newYear: nyEl.checked });
        applyTheme();
      };
    };

    ['save-progress', 'keep-awake', 'reading-brightness', 'ai-key', 'ai-base', 'ai-model'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', saveSettings);
      el.addEventListener('blur', saveSettings);
      if (id === 'reading-brightness') {
        el.addEventListener('input', () => {
          Storage.saveSettings({ readingBrightness: parseFloat(el.value) || 1 });
          Reader.applyBrightness();
        });
      }
    });

    document.getElementById('btn-clear-data').onclick = async () => {
      if (!confirm('Удалить библиотеку и файлы?')) return;
      await Storage.clearAll();
      Storage.seedIfEmpty();
      refreshAll();
      applyTheme();
      Reader.toast('Очищено');
    };
    document.getElementById('btn-export-data').onclick = () => {
      const blob = new Blob([JSON.stringify(Storage.exportAll(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'comicflip.json';
      a.click();
    };
    document.getElementById('btn-import-data').onclick = () => document.getElementById('import-data-file').click();
    document.getElementById('import-data-file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        Storage.importAll(JSON.parse(await f.text()));
        refreshAll();
        Reader.toast('Импортировано');
      } catch (_) { Reader.toast('Файл не подошёл'); }
      e.target.value = '';
    };

    document.getElementById('modal-bg').onclick = closeModal;

    document.getElementById('reader-close').onclick = () => Reader.close();
    document.getElementById('page-next').onclick = () => Reader.nextPage();
    document.getElementById('page-prev').onclick = () => Reader.prevPage();
    document.getElementById('reader-mode').onclick = () => Reader.cycleMode();
    document.getElementById('reader-translate').onclick = () => Reader.translatePage();
    document.getElementById('page-indicator').onclick = () => {
      const st = Reader.getState();
      const n = prompt('Страница 1–' + st.total, String(st.pageIndex + 1));
      if (n) Reader.goToPage(parseInt(n, 10));
    };

    let touchX = null;
    const stage = document.getElementById('reader-stage');
    stage.addEventListener('touchstart', (e) => { touchX = e.changedTouches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (touchX == null) return;
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 60) {
        if (dx < 0) Reader.nextPage();
        else Reader.prevPage();
      }
      touchX = null;
    }, { passive: true });
  }

  return { init, refreshAll, showView };
})();

document.addEventListener('DOMContentLoaded', () => {
  try { App.init(); }
  catch (e) {
    console.error(e);
    alert('Ошибка запуска: ' + e.message);
  }
});
