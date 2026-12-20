/**
 * ComicFlip Reader — reliable mobile reading
 */
const Reader = (() => {
  let state = {
    comic: null,
    pageIndex: 0,
    total: 0,
    mode: 'page',
    pdfDoc: null,
    kind: 'none',
    objectUrls: [],
    wakeLock: null,
    uiHidden: false,
  };

  const canvas = () => document.getElementById('reader-canvas');
  const stage = () => document.getElementById('reader-stage');
  const layer = () => document.getElementById('bubble-layer');

  async function open(comic) {
    await closeInternal(false);
    state.comic = comic;
    state.mode = 'page';
    state.uiHidden = false;
    showChrome(true);

    document.getElementById('reader-title').textContent = comic.title || 'Комикс';
    document.getElementById('view-reader').classList.add('active');
    document.getElementById('bottom-nav')?.classList.add('hidden');
    document.getElementById('topbar')?.classList.add('hidden');
    document.getElementById('fab-import')?.classList.add('hidden');
    applyBrightness();

    showLoader(true);
    try {
      await prepare(comic);
      const start = comic.progress?.page ? Math.max(0, comic.progress.page - 1) : 0;
      state.pageIndex = Math.min(start, Math.max(0, state.total - 1));
      await render();
      updateUI();
      requestWakeLock();
    } catch (e) {
      console.error(e);
      toast('Не открылось: ' + (e.message || e));
    } finally {
      showLoader(false);
    }
  }

  async function close() { await closeInternal(true); }

  async function closeInternal(save) {
    if (save && state.comic && Storage.getSettings().saveProgress !== false && state.total) {
      Storage.setProgress(state.comic.id, state.pageIndex + 1, state.total);
    }
    releaseWakeLock();
    if (state.pdfDoc) { try { state.pdfDoc.destroy(); } catch (_) {} }
    state.pdfDoc = null;
    state.objectUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    state.objectUrls = [];
    state.comic = null;
    state.kind = 'none';
    state.total = 0;
    if (layer()) layer().innerHTML = '';
    hideSheet();
    document.getElementById('view-reader')?.classList.remove('active');
    document.getElementById('bottom-nav')?.classList.remove('hidden');
    document.getElementById('topbar')?.classList.remove('hidden');
    document.getElementById('fab-import')?.classList.remove('hidden');
    if (window.App?.refreshAll) App.refreshAll();
  }

  async function prepare(comic) {
    state.total = comic.pageCount || 1;
    state.kind = comic.storage || 'none';
    state.pdfDoc = null;

    if (comic.storage === 'pdf') {
      const rec = await CFDB.getFile(comic.id);
      if (!rec?.blob) throw new Error('PDF не найден на устройстве');
      const data = await rec.blob.arrayBuffer();
      state.pdfDoc = await pdfjsLib.getDocument({ data }).promise;
      state.total = state.pdfDoc.numPages;
      state.kind = 'pdf';
    } else if (comic.storage === 'images') {
      state.kind = 'images';
      state.total = comic.pageCount || 1;
    } else {
      state.kind = 'none';
      state.total = comic.pageCount || comic.progress?.total || 1;
    }
  }

  async function render() {
    const c = canvas();
    const ctx = c.getContext('2d');
    if (layer()) layer().innerHTML = '';
    hideSheet();

    if (state.kind === 'none') {
      placeholder(c, ctx);
      bindTaps();
      return;
    }

    if (state.kind === 'pdf' && state.pdfDoc) {
      const page = await state.pdfDoc.getPage(state.pageIndex + 1);
      const base = page.getViewport({ scale: 1 });
      const maxW = stage().clientWidth || 360;
      const maxH = stage().clientHeight || 500;
      const scale = Math.min(maxW / base.width, maxH / base.height, 2.2);
      const vp = page.getViewport({ scale });
      c.width = vp.width;
      c.height = vp.height;
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    } else if (state.kind === 'images') {
      const rec = await CFDB.getPage(state.comic.id, state.pageIndex);
      if (!rec?.blob) {
        placeholder(c, ctx, 'Страница не найдена');
        bindTaps();
        return;
      }
      const url = URL.createObjectURL(rec.blob);
      state.objectUrls.push(url);
      await drawImage(c, ctx, url);
    }

    if (state.mode === 'panel') drawGridPanels(c);
    bindTaps();
  }

  function drawGridPanels(c) {
    const L = layer();
    if (!L) return;
    const w = c.width, h = c.height;
    const boxes = [
      { x: 0.03, y: 0.03, ww: 0.45, hh: 0.45 },
      { x: 0.52, y: 0.03, ww: 0.45, hh: 0.45 },
      { x: 0.03, y: 0.52, ww: 0.45, hh: 0.45 },
      { x: 0.52, y: 0.52, ww: 0.45, hh: 0.45 },
    ];
    boxes.forEach((b) => {
      const el = document.createElement('div');
      el.className = 'hit';
      el.style.left = b.x * w + 'px';
      el.style.top = b.y * h + 'px';
      el.style.width = b.ww * w + 'px';
      el.style.height = b.hh * h + 'px';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        L.querySelectorAll('.hit').forEach(n => n.classList.remove('on'));
        el.classList.add('on');
      });
      L.appendChild(el);
    });
  }

  function placeholder(c, ctx, msg) {
    const w = stage()?.clientWidth || 360;
    const h = stage()?.clientHeight || 500;
    c.width = w; c.height = h;
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#888';
    ctx.font = '15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(msg || 'Нет файла — импортируй PDF / CBZ', w / 2, h / 2 - 8);
    ctx.font = '13px system-ui';
    ctx.fillText((state.pageIndex + 1) + ' / ' + state.total, w / 2, h / 2 + 16);
  }

  function drawImage(c, ctx, url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxW = stage()?.clientWidth || 360;
        const maxH = stage()?.clientHeight || 500;
        const scale = Math.min(maxW / img.width, maxH / img.height, 2.2);
        c.width = Math.max(1, Math.floor(img.width * scale));
        c.height = Math.max(1, Math.floor(img.height * scale));
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve();
      };
      img.onerror = () => { placeholder(c, ctx, 'Ошибка картинки'); resolve(); };
      img.src = url;
    });
  }

  function bindTaps() {
    const st = stage();
    if (!st) return;
    st.onclick = (e) => {
      if (e.target.closest('.hit') || e.target.closest('.ai-sheet')) return;
      const rect = st.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < rect.width * 0.28) prevPage();
      else if (x > rect.width * 0.72) nextPage();
      else toggleChrome();
    };
  }

  function updateUI() {
    const cur = document.getElementById('page-current');
    const tot = document.getElementById('page-total');
    if (cur) cur.textContent = String(state.pageIndex + 1);
    if (tot) tot.textContent = String(state.total);
    const fill = document.getElementById('reader-progress-fill');
    if (fill) fill.style.width = (state.total ? ((state.pageIndex + 1) / state.total) * 100 : 0) + '%';
  }

  async function nextPage() {
    if (state.pageIndex >= state.total - 1) return;
    state.pageIndex++;
    showLoader(true);
    await render();
    showLoader(false);
    updateUI();
    persist();
  }

  async function prevPage() {
    if (state.pageIndex <= 0) return;
    state.pageIndex--;
    showLoader(true);
    await render();
    showLoader(false);
    updateUI();
    persist();
  }

  async function goToPage(n) {
    const idx = Math.max(0, Math.min(state.total - 1, n - 1));
    if (idx === state.pageIndex) return;
    state.pageIndex = idx;
    showLoader(true);
    await render();
    showLoader(false);
    updateUI();
    persist();
  }

  function persist() {
    if (state.comic && Storage.getSettings().saveProgress !== false) {
      Storage.setProgress(state.comic.id, state.pageIndex + 1, state.total);
    }
  }

  function cycleMode() {
    state.mode = state.mode === 'page' ? 'panel' : 'page';
    toast(state.mode === 'panel' ? 'Режим: панели' : 'Режим: страница');
    render();
  }

  function showChrome(on) {
    state.uiHidden = !on;
    document.getElementById('reader-toolbar')?.classList.toggle('hid', !on);
    document.getElementById('reader-controls')?.classList.toggle('hid', !on);
  }
  function toggleChrome() { showChrome(state.uiHidden); }

  function applyBrightness() {
    const b = Storage.getSettings().readingBrightness || 1;
    if (stage()) stage().style.filter = b === 1 ? '' : 'brightness(' + b + ')';
  }

  async function requestWakeLock() {
    if (Storage.getSettings().keepAwake === false) return;
    try {
      if ('wakeLock' in navigator) {
        state.wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (_) {}
  }
  function releaseWakeLock() {
    try { state.wakeLock?.release(); } catch (_) {}
    state.wakeLock = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.comic) requestWakeLock();
  });

  function showSheet(title, text, comicFont) {
    let el = document.getElementById('ai-sheet');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ai-sheet';
      el.className = 'ai-sheet';
      stage()?.appendChild(el);
    }
    el.classList.remove('hidden');
    el.innerHTML = '<h4>' + esc(title) + '</h4><p class="' + (comicFont ? 'comic-font' : '') + '">' + esc(text) + '</p>' +
      '<button class="btn btn-secondary btn-block" style="margin-top:12px" type="button" id="ai-sheet-close">Закрыть</button>';
    document.getElementById('ai-sheet-close').onclick = hideSheet;
  }
  function hideSheet() { document.getElementById('ai-sheet')?.classList.add('hidden'); }

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function toast(msg) {
    let t = document.getElementById('cf-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'cf-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._tm);
    t._tm = setTimeout(() => { t.style.opacity = '0'; }, 2200);
  }

  function showLoader(on) {
    document.getElementById('reader-loader')?.classList.toggle('hidden', !on);
  }

  async function translatePage() {
    const key = Storage.getSettings().aiKey;
    if (!key) {
      showSheet('Перевод', 'Добавь API-ключ в Настройках — тогда здесь появится перевод страницы.');
      return;
    }
    showSheet('Перевод', 'Запрос…');
    const res = await AI.translateText(
      'Комикс «' + (state.comic?.title || '') + '», страница ' + (state.pageIndex + 1) + '. Кратко опиши сцену и предложи перевод типичных реплик.',
      { context: state.comic?.title || '' }
    );
    showSheet('Перевод', res.text, true);
  }

  return {
    open, close, nextPage, prevPage, goToPage, cycleMode,
    translatePage, showSheet, applyBrightness, toast,
    getState: () => state,
  };
})();
