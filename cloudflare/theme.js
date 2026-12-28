// Inline with a CSP hash, so restoring the palette never waits for a download.
(() => {
  try {
    const root = document.documentElement;
    const theme = localStorage.getItem('sba-theme');
    if (theme && /^[a-z]{1,24}$/.test(theme)) root.dataset.theme = theme;
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (bg) document.querySelector('meta[name=theme-color]').content = bg;
  } catch { /* Storage may be disabled. The default palette still works. */ }
})();
