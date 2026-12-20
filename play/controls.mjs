// Pick an input presentation on launch. Keep a small desktop window and a
// touch-enabled laptop with a primary trackpad on the desktop UI. The game
// still responds to every input device and reflows when its canvas changes.
export function controlsFor({ phone, coarse, hover, touchPoints }) {
  return phone || (coarse && !hover && touchPoints > 0) ? 'touch' : 'desktop';
}

export function controlHint(kind, width, height) {
  if (kind !== 'touch') {
    return 'Click or hold an enemy to attack. In the workshop, Space starts the next wave. Esc pauses combat.';
  }
  const action = width < height ? 'Turn sideways for a wider battlefield.' : 'Drag to aim a spell.';
  return 'Tap or hold to attack. Swipe through upgrades. ' + action;
}

export function detectControls(browser) {
  const { navigator } = browser;
  return controlsFor({
    phone: navigator.userAgentData?.mobile === true ||
      /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent),
    coarse: browser.matchMedia('(pointer: coarse)').matches,
    hover: browser.matchMedia('(hover: hover)').matches,
    touchPoints: navigator.maxTouchPoints,
  });
}

// A browser can expose WebGL2RenderingContext even when its graphics driver
// can't create one. Probe a detached surface so Winit owns the real canvas.
export function supportsGraphics(doc) {
  let gl;
  try {
    const probe = doc.createElement('canvas');
    probe.width = probe.height = 1;
    gl = probe.getContext('webgl2', { antialias: false });
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  } finally {
    // Release the temporary context on devices with a small context budget.
    try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  }
}

// Keep WebAssembly streaming compilation. Count decoded bytes against the
// matching build's file size, even when the server compresses the response.
export function trackDownload(response, bytes, onProgress) {
  if (!response.ok) throw new Error("Game download failed");
  if (!response.body || typeof TransformStream !== 'function' ||
      !Number.isSafeInteger(bytes) || bytes < 1) return response;
  let total = 0;
  let last = -1;
  const progress = new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      const percent = Math.min(100, Math.floor(total * 100 / bytes));
      if (percent !== last) {
        onProgress(percent);
        last = percent;
      }
      controller.enqueue(chunk);
    }
  });
  return new Response(response.body.pipeThrough(progress), {headers: response.headers});
}

// Resource timing is optional. The Rust renderer alone confirms that the
// required artwork decoded and reached the game. Never infer readiness from
// a static file total, which varies with the scene and browser cache.
export function waitForArt(canvas, { timeout = 120000, onFiles } = {}) {
  const browser = canvas.ownerDocument.defaultView;
  return new Promise((resolve, reject) => {
    const observer = new browser.MutationObserver(check);
    let downloads;
    let limit;
    let finished = false;
    function finish(error) {
      if (finished) return;
      finished = true;
      browser.clearTimeout(limit);
      observer.disconnect();
      downloads?.disconnect();
      if (error) reject(error);
      else resolve();
    }
    function renew() {
      browser.clearTimeout(limit);
      limit = browser.setTimeout(() => finish(new Error('Game startup timed out')), timeout);
    }
    function check() {
      const state = canvas.dataset.ready;
      if (state) finish(state === 'true' ? null : new Error('Artwork validation failed'));
    }
    observer.observe(canvas, { attributes: true, attributeFilter: ['data-ready'] });
    renew();
    check();
    if (finished || !browser.PerformanceObserver) return;
    const root = new URL('./assets/', canvas.ownerDocument.baseURI).href;
    const seen = new Set();
    try {
      downloads = new browser.PerformanceObserver(list => {
        if (finished) return;
        const before = seen.size;
        for (const entry of list.getEntries()) {
          if (entry.name.startsWith(root) && !(entry.responseStatus >= 400) &&
              entry.decodedBodySize > 0) seen.add(entry.name);
        }
        if (seen.size > before) {
          // A slow, active connection gets a full inactivity window.
          renew();
          onFiles?.(seen.size);
        }
      });
      downloads.observe({ type: 'resource', buffered: true });
    } catch {
      // Browsers can restrict timing data. Keep the renderer gate and timeout.
      downloads?.disconnect();
      downloads = undefined;
    }
  });
}
