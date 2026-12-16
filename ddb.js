function norm(s) {
  return String(s || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').toLowerCase();
}

function postDescriptionToRoll20(name, description) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  console.log('[B20I] desc button clicked for ' + name);
  browser.runtime.sendMessage({
    cmd: 'npcDescription',
    data: {
      name: name,
      characterName: monster.trim(),
      description: description,
      isMonster: location.pathname.indexOf('/monsters/') !== -1,
      postNow: true
    }
  }).catch(() => {});
}

const ROLL_BTN_SEL = '.ct-beyond20-roll, .ct-beyond20-roll-display, .ct-beyond20-custom-roll-button, .ct-beyond20-spell-icon, .ct-beyond20-custom-roll';

function injectButtons() {
  const stat = document.querySelector('.mon-stat-block') || document.querySelector('[class*="mon-stat-block"]') || document.body;
  stat.querySelectorAll('strong').forEach((strong) => {
    if (strong.dataset.b20iDone) return;
    const p = strong.closest('p') || strong.parentElement;
    if (!p) return;
    const name = strong.textContent.replace(/[.\s]+$/, '').trim();
    const clone = p.cloneNode(true);
    clone.querySelectorAll(ROLL_BTN_SEL + ', .b20i-desc-btn').forEach((n) => n.remove());
    const desc = clone.innerHTML.trim();
    if (!name || !desc || name.length > 80) return;
    if (!/[A-Za-z]/.test(name)) return;
    if (/^[\d+\-–()d\s]+$/i.test(name)) return;
    if (name.endsWith(':')) return;
    let container = strong;
    for (let i = 0; i < 6 && container; i++) {
      container = container.parentElement;
      if (container && container.querySelector(ROLL_BTN_SEL)) break;
    }
    const anchor = (container && container.querySelector(ROLL_BTN_SEL)) || strong;
    if (anchor.parentNode.querySelector(':scope > .b20i-desc-btn, :scope > div > .b20i-desc-btn')) return;
    strong.dataset.b20iDone = '1';
    const b = document.createElement('button');
    b.className = 'b20i-desc-btn';
    b.textContent = name;
    b.title = 'Post "' + name + '" description to Roll20 chat';
    b.style.cssText = 'display:block;margin:0 0 2px 0;cursor:pointer;font-size:12px;font-weight:bold;background:none;color:#58a6ff;text-decoration:underline;border:2px solid #2b6cb0;border-radius:4px;padding:1px 6px;';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      postDescriptionToRoll20(name, desc);
    });
    const wrap = document.createElement('div');
    wrap.className = 'b20i-desc-wrap';
    wrap.appendChild(b);
    const host = (container && container !== document.body && container.querySelector(ROLL_BTN_SEL)) ? container : strong.parentNode;
    host.insertBefore(wrap, host.firstChild);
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
