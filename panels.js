/**
 * Panel detector — main thread API using panels.worker.js
 */

const Panels = (() => {
  let worker = null;
  let seq = 0;
  const pending = new Map();

  function getWorker() {
    if (worker) return worker;
    try {
      worker = new Worker('js/panels.worker.js');
      worker.onmessage = (e) => {
        const { ok, panels, error } = e.data || {};
        // resolve oldest pending
        const keys = [...pending.keys()];
        const id = keys[0];
        if (id == null) return;
        const { resolve, reject } = pending.get(id);
        pending.delete(id);
        if (ok) resolve(panels);
        else reject(new Error(error || 'panel detect failed'));
      };
      worker.onerror = (err) => {
        pending.forEach(({ reject }) => reject(err));
        pending.clear();
      };
    } catch (e) {
      worker = null;
    }
    return worker;
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @returns {Promise<Array<{x,y,w,h}>>} normalized 0..1 boxes
   */
  function detectFromCanvas(canvas) {
    return new Promise((resolve, reject) => {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) {
        resolve([]);
        return;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let imageData;
      try {
        imageData = ctx.getImageData(0, 0, w, h);
      } catch (e) {
        reject(e);
        return;
      }

      const wk = getWorker();
      if (!wk) {
        // sync fallback rough grid
        resolve([
          { x: 0.03, y: 0.03, w: 0.45, h: 0.45 },
          { x: 0.52, y: 0.03, w: 0.45, h: 0.45 },
          { x: 0.03, y: 0.52, w: 0.45, h: 0.45 },
          { x: 0.52, y: 0.52, w: 0.45, h: 0.45 },
        ]);
        return;
      }

      const id = ++seq;
      pending.set(id, { resolve, reject });
      wk.postMessage(
        {
          type: 'detect',
          width: w,
          height: h,
          buffer: imageData.data.buffer,
          options: {},
        },
        [imageData.data.buffer]
      );
    });
  }

  /**
   * Very rough speech-bubble candidates: bright rounded regions via sampling
   * (not full CV — good enough for demo navigation)
   */
  function guessBubblesFromCanvas(canvas, max = 6) {
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return [];
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let data;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch {
      return [];
    }

    const cellW = Math.floor(w / 8);
    const cellH = Math.floor(h / 10);
    const candidates = [];

    for (let cy = 1; cy < 9; cy++) {
      for (let cx = 0; cx < 8; cx++) {
        const x0 = cx * cellW;
        const y0 = cy * cellH;
        let bright = 0, n = 0;
        for (let y = y0; y < y0 + cellH; y += 3) {
          for (let x = x0; x < x0 + cellW; x += 3) {
            const i = (y * w + x) * 4;
            const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            if (g > 200) bright++;
            n++;
          }
        }
        const ratio = n ? bright / n : 0;
        if (ratio > 0.45) {
          candidates.push({
            x: (x0 + cellW * 0.05) / w,
            y: (y0 + cellH * 0.05) / h,
            w: (cellW * 0.9) / w,
            h: (cellH * 1.4) / h,
            score: ratio,
          });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    // merge overlapping roughly
    const out = [];
    candidates.forEach((c) => {
      const hit = out.some((o) => overlap(o, c) > 0.35);
      if (!hit) out.push(c);
    });
    return out.slice(0, max).map(({ x, y, w, h }) => ({ x, y, w, h }));
  }

  function overlap(a, b) {
    const ax2 = a.x + a.w, ay2 = a.y + a.h;
    const bx2 = b.x + b.w, by2 = b.y + b.h;
    const ix = Math.max(0, Math.min(ax2, bx2) - Math.max(a.x, b.x));
    const iy = Math.max(0, Math.min(ay2, by2) - Math.max(a.y, b.y));
    const inter = ix * iy;
    const uni = a.w * a.h + b.w * b.h - inter;
    return uni ? inter / uni : 0;
  }

  return { detectFromCanvas, guessBubblesFromCanvas };
})();
