/**
 * OCR via Tesseract.js (lazy-loaded from CDN)
 */

const OCR = (() => {
  let workerPromise = null;
  let ready = false;

  async function ensure() {
    if (ready && window.Tesseract) return;
    if (!window.Tesseract) {
      await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    }
    ready = true;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Не удалось загрузить Tesseract.js'));
      document.head.appendChild(s);
    });
  }

  /**
   * Recognize text from canvas or dataURL
   * @param {HTMLCanvasElement|string} source
   * @param {string} lang - e.g. 'eng+rus'
   * @param {(p:number)=>void} onProgress
   */
  async function recognize(source, lang = 'eng+rus', onProgress) {
    await ensure();
    const result = await Tesseract.recognize(source, lang, {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress(Math.round((m.progress || 0) * 100));
        }
      },
    });
    const text = (result?.data?.text || '').trim();
    const words = result?.data?.words || [];
    return { text, words, confidence: result?.data?.confidence };
  }

  /**
   * Crop panel/bubble region from main canvas and OCR
   */
  async function recognizeRegion(canvas, box, lang = 'eng+rus', onProgress) {
    // box: {x,y,w,h} normalized
    const sx = Math.floor(box.x * canvas.width);
    const sy = Math.floor(box.y * canvas.height);
    const sw = Math.max(8, Math.floor(box.w * canvas.width));
    const sh = Math.max(8, Math.floor(box.h * canvas.height));
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    tmp.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    // upscale small regions for better OCR
    if (sw < 400) {
      const scale = Math.min(2.5, 400 / sw);
      const up = document.createElement('canvas');
      up.width = Math.floor(sw * scale);
      up.height = Math.floor(sh * scale);
      const uctx = up.getContext('2d');
      uctx.imageSmoothingEnabled = true;
      uctx.drawImage(tmp, 0, 0, up.width, up.height);
      return recognize(up, lang, onProgress);
    }
    return recognize(tmp, lang, onProgress);
  }

  return { recognize, recognizeRegion, ensure };
})();
