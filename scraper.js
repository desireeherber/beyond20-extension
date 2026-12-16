function scrapeAndStore() {
  const stat = document.querySelector('.mon-stat-block') ||
    document.querySelector('[class*="mon-stat-block"]') ||
    document.querySelector('[class*="statBlock"]') ||
    document.body;
  const map = {};
  stat.querySelectorAll('p').forEach((p) => {
    const strong = p.querySelector('strong');
    if (!strong) return;
    const name = strong.textContent.replace(/[.\s]+$/, '').trim();
    const desc = p.textContent.trim();
    if (name && desc && name.length < 80) map[name] = desc;
  });
  const keys = Object.keys(map);
  console.log('[B20I] scrape found ' + keys.length + ' actions (stat block: ' + !!document.querySelector('.mon-stat-block') + ')');
  if (!keys.length) return;
  browser.storage.local.get({ b20iActions: {} }).then((d) => {
    const merged = Object.assign({}, d.b20iActions, map);
    browser.storage.local.set({ b20iActions: merged }).then(() => {
      console.log('[B20I] stored ' + Object.keys(merged).length + ' total actions');
    });
  });
}

scrapeAndStore();
setTimeout(scrapeAndStore, 2000);
setTimeout(scrapeAndStore, 6000);
setTimeout(scrapeAndStore, 12000);
