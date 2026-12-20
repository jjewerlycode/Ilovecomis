/**
 * Panel detection worker — heuristic CV on ImageData
 * Looks for horizontal/vertical gutters (light or dark bands)
 */

self.onmessage = (e) => {
  const { type, width, height, buffer, options } = e.data || {};
  if (type !== 'detect') return;

  try {
    const data = new Uint8ClampedArray(buffer);
    const panels = detectPanels(data, width, height, options || {});
    self.postMessage({ ok: true, panels });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message ? err.message : err) });
  }
};

function grayAt(data, w, x, y) {
  const i = (y * w + x) * 4;
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
}

function rowVariance(data, w, y, step) {
  let sum = 0, sum2 = 0, n = 0;
  for (let x = 0; x < w; x += step) {
    const g = grayAt(data, w, x, y);
    sum += g;
    sum2 += g * g;
    n++;
  }
  if (!n) return 0;
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

function colVariance(data, w, h, x, step) {
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 0; y < h; y += step) {
    const g = grayAt(data, w, x, y);
    sum += g;
    sum2 += g * g;
    n++;
  }
  if (!n) return 0;
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

function findGutters1D(scores, minGap, thresholdRatio) {
  const sorted = scores.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 1;
  const thr = median * thresholdRatio;
  const gutters = [];
  let runStart = -1;
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] < thr) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const len = i - runStart;
      if (len >= minGap) gutters.push({ start: runStart, end: i - 1, mid: (runStart + i - 1) / 2 });
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    const len = scores.length - runStart;
    if (len >= minGap) gutters.push({ start: runStart, end: scores.length - 1, mid: (runStart + scores.length - 1) / 2 });
  }
  return gutters;
}

function detectPanels(data, w, h, options) {
  const step = options.step || 2;
  const minGutter = options.minGutter || Math.max(3, Math.floor(Math.min(w, h) * 0.012));
  const thresholdRatio = options.thresholdRatio || 0.35;
  const margin = options.margin || 0.02;

  const rowScores = [];
  for (let y = 0; y < h; y++) rowScores.push(rowVariance(data, w, y, step));
  const colScores = [];
  for (let x = 0; x < w; x++) colScores.push(colVariance(data, w, h, x, step));

  const hGutters = findGutters1D(rowScores, minGutter, thresholdRatio);
  const vGutters = findGutters1D(colScores, minGutter, thresholdRatio);

  // split into bands by gutters
  function bandsFromGutters(gutters, size) {
    const cuts = [0];
    gutters.forEach(g => cuts.push(Math.round(g.mid)));
    cuts.push(size);
    cuts.sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      if (b - a > size * 0.06) bands.push([a, b]);
    }
    return bands.length ? bands : [[0, size]];
  }

  const rows = bandsFromGutters(hGutters, h);
  const cols = bandsFromGutters(vGutters, w);

  const panels = [];
  const mx = w * margin;
  const my = h * margin;

  // reading order: row by row, LTR (western/ru comics usually)
  rows.forEach(([y0, y1]) => {
    cols.forEach(([x0, x1]) => {
      const x = x0 + mx * 0.25;
      const y = y0 + my * 0.25;
      const ww = (x1 - x0) - mx * 0.5;
      const hh = (y1 - y0) - my * 0.5;
      if (ww > w * 0.08 && hh > h * 0.08) {
        panels.push({
          x: x / w,
          y: y / h,
          w: ww / w,
          h: hh / h,
        });
      }
    });
  });

  // fallback grid if almost nothing
  if (panels.length < 2) {
    return [
      { x: 0.03, y: 0.03, w: 0.45, h: 0.45 },
      { x: 0.52, y: 0.03, w: 0.45, h: 0.45 },
      { x: 0.03, y: 0.52, w: 0.45, h: 0.45 },
      { x: 0.52, y: 0.52, w: 0.45, h: 0.45 },
    ];
  }

  // limit
  return panels.slice(0, 16);
}
