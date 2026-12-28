// Only the original app may unlock accounts or render transfer controls.
(() => {
  const {entry, style, deps, styleSize} = document.currentScript.dataset;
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
  retry.hidden = true;
  first.className = guide ? 'guide' : 'mb-loading';
  if (guide) first.querySelector('.steps').classList.add('mb-guide');

  function launch() {
    let timer, leaving = false, ready = false;
    const observer = new MutationObserver(() => {
      if (!root.childElementCount) return;
      ready = true;
      clearTimeout(timer);
      observer.disconnect();
      if ('serviceWorker' in navigator) {
        const warm = () => navigator.serviceWorker.ready.then(reg =>
          reg.active?.postMessage({type:'moneybox-cache-extras'})
        ).catch(() => {});
        warm();
        window.addEventListener('online', warm);
      }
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
      if (ready || root.childElementCount) return;
      clearTimeout(timer);
      leaving = false;
      first.dataset.stage = stage;
      wait.hidden = true;
      if (guide) retry.querySelector('p').textContent = 'بررسی اطلاعات قبلی کامل نشد';
      retry.hidden = false;
    }

    // A fresh document clears the browser module map and pending IDB requests.
    // Never run two entry points against the same vault in a single window.
    function restart() {
      if (ready || leaving || root.childElementCount) return;
      leaving = true;
      clearTimeout(timer);
      retry.hidden = true;
      wait.hidden = false;
      const next = new URL(url);
      next.searchParams.set('mb-retry', String(Date.now()));
      timer = setTimeout(() => fail('navigation'), 6000);
      location.replace(next.href);
    }
    retry.querySelector('a').addEventListener('click', event => {
      event.preventDefault();
      restart();
    });
    function recover(stage) {
      if (ready || leaving || !retry.hidden) return;
      if (apple && !guide && !retried && document.visibilityState === 'visible' &&
          (navigator.onLine || navigator.serviceWorker?.controller)) restart();
      else fail(stage);
    }
    function watch(stage, ms) {
      clearTimeout(timer);
      first.dataset.stage = stage;
      timer = setTimeout(() => recover(stage), ms);
    }

    // WebKit can block painting behind a <link> and throw when reading
    // cssRules after an interrupted transfer. Fetch the same-origin Vite
    // stylesheet as data instead. Its font and image URLs are root-relative.
    async function stylesheet() {
      const controller = new AbortController();
      async function read(path) {
        const response = await fetch(path, {
          mode:'same-origin', redirect:'error', signal:controller.signal,
          cache:path === style ? 'force-cache' : 'reload'
        });
        if (!response.ok || !/^text\/css\b/i.test(response.headers.get('content-type') || '')) {
          throw Error('Missing stylesheet');
        }
        const text = await response.text();
        if (text.length !== Number(styleSize)) throw Error('Incomplete stylesheet');
        return text;
      }
      // A slow connection can still finish the original while we try again.
      let backoff, wake;
      const delay = new Promise(resolve => { wake = resolve; backoff = setTimeout(resolve, 2400); });
      const primary = read(style);
      primary.catch(wake);
      const fallback = delay.then(() => read(style+'?mb-retry='+Date.now()));
      try {
        const css = document.createElement('style');
        css.textContent = await Promise.any([primary, fallback]);
        document.head.append(css);
      } finally {
        clearTimeout(backoff);
        controller.abort();
      }
    }

    // Fetch the entry in parallel, but never run it before CSS is ready.
    // The module map deduplicates the preload and import in supporting engines.
    async function load() {
      const main = retried ? entry+'?mb-retry='+Date.now() : entry;
      const preload = document.createElement('link');
      preload.rel = 'modulepreload';
      preload.href = main;
      document.head.append(preload);
      // A single deadline covers ALL downloads. Do not reset it for each file.
      // One fresh document is allowed for a stalled Apple module map.
      watch('module', apple && !guide && !retried ? 6000 : 9000);
      let styled = false;
      const css = stylesheet().then(() => { styled = true; }, () => { throw 'style'; });
      const modules = Promise.all(deps.split(' ').map(path => import(path)))
        .then(() => { if (!styled && retry.hidden && !leaving) first.dataset.stage = 'style'; });
      try {
        await Promise.all([css, modules]);
      } catch (error) {
        if (leaving || ready || !retry.hidden) return;
        if (error === 'style') fail('style');
        else recover('module');
        return;
      }
      if (ready || leaving || !retry.hidden) return;
      try {
        await import(main);
      } catch (error) {
        recover(error instanceof TypeError ? 'module' : 'execution');
        return;
      }
      // Never bypass the local lock while waiting for IndexedDB.
      if (!ready && !leaving && retry.hidden) watch('startup', 5000);
    }
    void load();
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
