function norm(s) {
  return String(s || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').toLowerCase();
}

function postDescriptionToRoll20(name, description) {
  console.log('[B20I] desc button clicked for ' + name);
  browser.runtime.sendMessage({
    cmd: 'npcDescription',
    data: {
      name: name,
      description: description,
      isMonster: location.pathname.indexOf('/monsters/') !== -1,
      postNow: true
    }
  }).catch(() => {});
}

function injectButtons() {
  browser.storage.local.get({ b20iActions: {} }).then((d) => {
    const actions = d.b20iActions || {};
    const names = Object.keys(actions);
    if (!names.length) return;
    document.querySelectorAll('.ct-beyond20-roll, .ct-beyond20-roll-display, .ct-beyond20-custom-roll-button').forEach((btn) => {
      if (btn.parentNode && btn.parentNode.querySelector('.b20i-desc-btn')) return;
      const text = norm(btn.textContent);
      const name = names.find((n) => text.indexOf(norm(n)) !== -1);
      if (!name) return;
      const b = document.createElement('button');
      b.className = 'b20i-desc-btn';
      b.textContent = '📄';
      b.title = 'Post "' + name + '" description to Roll20 chat';
      b.style.cssText = 'margin-left:4px;cursor:pointer;font-size:12px;';
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        postDescriptionToRoll20(name, actions[name]);
      });
      btn.parentNode.insertBefore(b, btn.nextSibling);
    });
  });
}

const btnObserver = new MutationObserver(() => injectButtons());
btnObserver.observe(document.documentElement, { childList: true, subtree: true });
setInterval(injectButtons, 1000);

console.log('[B20I] ddb listener loaded on ' + location.href);

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B20I active';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#060;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();
