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
  retry.hidden = true;
  first.className = guide ? 'guide' : 'mb-loading';
  if (guide) first.querySelector('.steps').classList.add('mb-guide');

  function launch() {
    let timer, leaving = false, ready = false, styled = false, loaded = false;
    let sheet, checkStyle;
    root.hidden = true;
    const observer = new MutationObserver(finish);
    function finish() {
      if (ready || leaving || !root.childElementCount || !styled) return;
      root.hidden = false;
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
    }
    observer.observe(root,{childList:true});

    function offerRetry(stage, slow = false) {
      if (ready) return;
      clearTimeout(timer);
      leaving = false;
      first.dataset.stage = stage;
      wait.hidden = true;
      retry.querySelector('p').textContent = guide ? 'بررسی اطلاعات قبلی کامل نشد' :
        slow ? 'بارگذاری طول کشیده است' : 'بارگذاری انجام نشد';
      retry.hidden = false;
    }

    // A fresh document clears the browser module map and pending IDB requests.
    // Never run two entry points against the same vault in a single window.
    function restart() {
      if (ready || leaving) return;
      leaving = true;
      clearTimeout(timer);
      retry.hidden = true;
      wait.hidden = false;
      const next = new URL(url);
      next.searchParams.set('mb-retry', String(Date.now()));
      timer = setTimeout(() => { offerRetry('navigation'); finish(); }, 12000);
      location.replace(next.href);
    }
    retry.querySelector('a').addEventListener('click', event => {
      event.preventDefault();
      restart();
    });
    // As in the original app, let the browser fetch and run Vite's complete
    // module alongside its stylesheet. Only retry a failed resource, once.
    // A slow download or a slow vault read must never reload the document.
    function loadModule(second = false) {
      const script = document.createElement('script');
      script.type = 'module';
      script.crossOrigin = 'anonymous';
      script.src = second ? entry+'?mb-retry='+Date.now() : entry;
      script.onload = () => { loaded = true; };
      script.onerror = () => {
        if (ready || leaving || root.childElementCount) return;
        if (!second) loadModule(true);
        else offerRetry('module');
      };
      document.head.append(script);
    }

    function styleReady() {
      styled = true;
      clearInterval(checkStyle);
      finish();
    }
    function loadStyle(second = false) {
      sheet = document.createElement('link');
      sheet.rel = 'stylesheet';
      sheet.crossOrigin = 'anonymous';
      sheet.href = second ? style+'?mb-retry='+Date.now() : style;
      sheet.onload = styleReady;
      sheet.onerror = () => {
        clearInterval(checkStyle);
        sheet.remove();
        if (ready || leaving) return;
        if (!second) loadStyle(true);
        else offerRetry('style');
      };
      // Some WebKit loads omit the load event. Never read cssRules.
      checkStyle = setInterval(() => {
        if (sheet.sheet) styleReady();
      }, 150);
      document.head.append(sheet);
    }
    timer = setTimeout(() => {
      offerRetry(!loaded ? 'module' : !styled ? 'style' : 'startup', true);
    }, 12000);
    loadModule();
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
