// No financial state is read by this first screen. Only the original app can
// unlock accounts or render transfer controls. Keep this predicate in sync
// with src/DeviceHome.tsx.
(() => {
  const {entry, style} = document.currentScript.dataset;
  const apple = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const guide = apple && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
  const first = document.getElementById('mb-first');
  const root = document.getElementById('root');
  first.className = guide ? 'guide' : 'mb-loading';
  if (guide) first.querySelector('.steps').classList.add('mb-guide');

  function launch() {
    let timer;
    const observer = new MutationObserver(() => {
      if (root.childElementCount) {
        clearTimeout(timer);
        if (guide) {
          // Keep the static guide only while the unlocked export view is present.
          first.querySelector('#mb-retry').hidden = true;
          first.querySelector('.steps').classList.remove('mb-guide');
          first.classList.add('ready');
        } else first.remove();
        observer.disconnect();
      }
    });
    observer.observe(root,{childList:true});
    const fail = () => {
      clearTimeout(timer);
      first.querySelector('.wait').hidden = true;
      const retry = first.querySelector('#mb-retry');
      retry.querySelector('p').textContent = guide
        ? 'بررسی اطلاعات قبلی کامل نشد.'
        : 'برنامه هنوز باز نشده است.';
      retry.hidden = false;
    };
    timer = setTimeout(fail,20000);
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = style;
    css.onerror = fail;
    css.onload = () => {
      const app = document.createElement('script');
      app.type = 'module';
      app.src = entry;
      app.onerror = fail;
      document.head.append(app);
    };
    const preload = document.createElement('link');
    preload.rel = 'modulepreload';
    preload.href = entry;
    document.head.append(preload,css);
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
