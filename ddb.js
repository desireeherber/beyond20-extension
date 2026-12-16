const seenDialogs = new Set();

function relay(data) {
  console.log('[B20I] DDB roll captured: ' + JSON.stringify(data).slice(0, 300));
  browser.runtime.sendMessage({ cmd: 'npcDescription', data }).catch(() => {});
}

function handleNode(node) {
  if (node.nodeType !== 1 || seenDialogs.has(node)) return;
  const msg = node.matches && node.matches('.beyond20-message') ? node
    : node.querySelector ? node.querySelector('.beyond20-message') : null;
  if (!msg) return;
  seenDialogs.add(node);

  const titleEl = msg.querySelector('.beyond20-header summary a') || msg.querySelector('.beyond20-title');
  const avatarEl = msg.querySelector('.beyond20-character-avatar');
  const descEl = msg.querySelector('.beyond20-description');
  const hasRoll = !!msg.querySelector('.beyond20-roll-result');

  relay({
    name: titleEl ? titleEl.textContent.trim() : '',
    characterName: avatarEl ? (avatarEl.getAttribute('title') || '') : '',
    isMonster: location.pathname.indexOf('/monsters/') !== -1,
    description: descEl ? descEl.textContent.trim() : '',
    hasRoll: hasRoll
  });
}

const observer = new MutationObserver((mutations) => {
  for (const m of mutations) {
    m.addedNodes.forEach(handleNode);
  }
});
observer.observe(document.documentElement, { childList: true, subtree: true });

document.addEventListener('Beyond20_roll', (event) => {
  if (event.detail && event.detail[0]) relay({ raw: true, name: event.detail[0].name, description: event.detail[0].description });
});

console.log('[B20I] ddb listener loaded on ' + location.href);
