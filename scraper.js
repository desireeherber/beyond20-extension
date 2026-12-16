function scrapeAndStore() {
  const stat = document.querySelector('.mon-stat-block');
  if (!stat) return;
  const map = {};
  stat.querySelectorAll('p').forEach((p) => {
    const strong = p.querySelector('strong');
    if (!strong) return;
    const name = strong.textContent.replace(/[.\s]+$/, '').trim();
    const desc = p.textContent.trim();
    if (name && desc) map[name] = desc;
  });
  const keys = Object.keys(map);
  if (!keys.length) return;
  browser.storage.local.get({ b20iActions: {} }).then((d) => {
    const merged = Object.assign({}, d.b20iActions, map);
    browser.storage.local.set({ b20iActions: merged }).then(() => {
      console.log('[B20I] scraped ' + keys.length + ' monster actions from ' + (document.querySelector('h1') || {}).textContent);
    });
  });
}

scrapeAndStore();
setTimeout(scrapeAndStore, 2000);
setTimeout(scrapeAndStore, 6000);
