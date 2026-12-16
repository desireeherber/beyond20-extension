const seenDialogs = new Set();

function relay(data) {
  console.log('[B20I] DDB roll captured: ' + JSON.stringify(data).slice(0, 300));
  browser.runtime.sendMessage({ cmd: 'npcDescription', data }).catch(() => {});
}

function scanDialogs() {
  document.querySelectorAll('.beyond20-message').forEach((msg) => {
    if (seenDialogs.has(msg)) return;
    const descEl = msg.querySelector('.beyond20-description');
    if (!descEl || !descEl.textContent.trim()) return;
    seenDialogs.add(msg);

    const titleEl = msg.querySelector('.beyond20-header summary a') || msg.querySelector('.beyond20-title');
    const avatarEl = msg.querySelector('.beyond20-character-avatar');
    const hasRoll = !!msg.querySelector('.beyond20-roll-result');

    relay({
      name: titleEl ? titleEl.textContent.trim() : '',
      characterName: avatarEl ? (avatarEl.getAttribute('title') || '') : '',
      isMonster: location.pathname.indexOf('/monsters/') !== -1,
      description: descEl.textContent.trim(),
      hasRoll: hasRoll
    });
  });
}

const observer = new MutationObserver(() => scanDialogs());
observer.observe(document.documentElement, { childList: true, subtree: true });
setInterval(scanDialogs, 500);

document.addEventListener('click', (event) => {
  const t = event.target;
  if (t && t.className && typeof t.className === 'string' && t.className.indexOf('beyond20-roll') !== -1) {
    console.log('[B20I] beyond20 roll button clicked: ' + (t.textContent || '').trim().slice(0, 60));
  }
}, true);

document.addEventListener('Beyond20_roll', (event) => {
  if (event.detail && event.detail[0]) relay({ raw: true, name: event.detail[0].name, description: event.detail[0].description });
});

console.log('[B20I] ddb listener loaded on ' + location.href);

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B20I active';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#060;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();
