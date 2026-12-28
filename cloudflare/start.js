// Only the original app may unlock accounts or render transfer controls.
(() => {
  const {entry, style} = document.currentScript.dataset;
  const apple = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const guide = apple && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
  const first = document.getElementById('mb-first');
  const root = document.getElementById('root');
  const wait = first.querySelector('.wait');
  const retry = first.querySelector('#mb-retry');
  const url = new URL(location.href);
  const retried = url.searchParams.has('mb-retry');
  url.searchParams.delete('mb-retry');
  first.className = guide ? 'guide' : 'mb-loading';
  if (guide) first.querySelector('.steps').classList.add('mb-guide');

  function launch() {
    let timer, checkSheet, leaving = false;
    const observer = new MutationObserver(() => {
      if (!root.childElementCount) return;
      clearTimeout(timer);
      observer.disconnect();
      if (guide) {
        retry.hidden = true;
        first.querySelector('.steps').classList.remove('mb-guide');
        first.classList.add('ready');
      } else first.remove();
      if (retried) {
        const current = new URL(location.href);
        current.searchParams.delete('mb-retry');
        history.replaceState(history.state, '', current);
      }
    });
    observer.observe(root,{childList:true});

    function fail(stage) {
      if (root.childElementCount) return;
      clearTimeout(timer);
      leaving = false;
      first.dataset.stage = stage;
      wait.hidden = true;
      if (guide) retry.querySelector('p').textContent = 'بررسی اطلاعات قبلی کامل نشد.';
      retry.hidden = false;
    }

    // A new document also releases stuck module loads and pending storage
    // requests. Preserve reminder links, the installed origin and all user data.
    function restart() {
      if (leaving || root.childElementCount) return;
      leaving = true;
      clearTimeout(timer);
      clearInterval(checkSheet);
      retry.hidden = true;
      wait.hidden = false;
      const next = new URL(url);
      next.searchParams.set('mb-retry', String(Date.now()));
      timer = setTimeout(() => fail('navigation'), 12000);
      location.replace(next.href);
    }
    for (const link of first.querySelectorAll('a')) {
      link.addEventListener('click', event => {
        event.preventDefault();
        restart();
      });
    }

    // An incomplete module might still run. Restart the document once instead
    // of injecting another copy while the first one is pending.
    function stalled(stage) {
      if (apple && !guide && !retried && document.visibilityState === 'visible' &&
          (navigator.onLine || navigator.serviceWorker?.controller)) restart();
      else fail(stage);
    }

    // Never initialize the app twice in one window. Retry only failed resource
    // loads. An evaluated module must go through the normal lock gate again.
    function asset(path, fresh) {
      return fresh ? path + '?mb-retry=' + Date.now() : path;
    }
    function loadApp(second = false) {
      const app = document.createElement('script');
      app.type = 'module';
      app.src = asset(entry, retried || second);
      app.onerror = () => {
        if (!leaving && !root.childElementCount) {
          if (second) fail('module');
          else loadApp(true);
        }
      };
      app.onload = () => {
        if (leaving || root.childElementCount) return;
        clearTimeout(timer);
        // DeviceGate renders nothing until its initial IndexedDB read returns.
        timer = setTimeout(() => stalled('startup'), 10000);
      };
      document.head.append(app);
    }

    function loadStyle(second = false) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = asset(style, retried || second);
      let settled = false;
      function finish(ok) {
        if (settled || leaving) return;
        settled = true;
        clearInterval(checkSheet);
        clearTimeout(timer);
        if (!ok) {
          css.remove();
          if (second) fail('style');
          else loadStyle(true);
          return;
        }
        timer = setTimeout(() => stalled('module'), 25000);
        loadApp();
      }
      css.onerror = () => finish(false);
      css.onload = () => finish(true);
      // Also accept an applied same-origin stylesheet if its load event is lost.
      checkSheet = setInterval(() => {
        if (css.sheet?.cssRules.length) finish(true);
      }, 400);
      timer = setTimeout(() => finish(false), 10000);
      document.head.append(css);
    }
    if (!retried) {
      const preload = document.createElement('link');
      preload.rel = 'modulepreload';
      preload.href = entry;
      document.head.append(preload);
    }
    loadStyle();
  }

  async function start() {
    if (guide) {
      // Fresh Safari tabs need only the instructions. Avoid creating a DB or
      // installing an offline cache before the user opens the installed app.
      try {
        if (typeof indexedDB.databases === 'function') {
          const dbs = await indexedDB.databases();
          if (!dbs.some(db => db.name === 'speedbox-accounting')) return;
        }
      } catch { /* Fall back to the app's protected migration path. */ }
    }
    launch();
  }
  void start();
})();
