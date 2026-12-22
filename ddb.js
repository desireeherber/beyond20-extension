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

function postAttackToRoll20(name, bonus, damageText, saveAttr, saveDc) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  browser.runtime.sendMessage({
    cmd: 'npcAttack',
    data: {
      name: name,
      characterName: monster.trim(),
      bonus: bonus || null,
      saveAttr: saveAttr || null,
      saveDc: saveDc || null,
      damageText: damageText,
      postNow: true
    }
  }).catch(() => {});
}

function injectButtons() {
  const stat = document.querySelector('.mon-stat-block') || document.querySelector('[class*="mon-stat-block"]') || document.body;
  stat.querySelectorAll('strong').forEach((strong) => {
    if (strong.dataset.b20iDone) return;
    const p = strong.closest('p') || strong.parentElement;
    if (!p) return;
    const name = strong.textContent.replace(/[.\s]+$/, '').trim();
    const clone = p.cloneNode(true);
    clone.querySelectorAll(ROLL_BTN_SEL + ', .b20i-desc-wrap, .b20i-desc-btn, .b20i-atk-btn').forEach((n) => n.remove());
    const desc = clone.innerHTML.trim();
    if (!name || !desc || name.length > 80) return;
    if (!/[A-Za-z]/.test(name)) return;
    if (/^[\d+\-–()d\s]+$/i.test(name)) return;
    if (name.endsWith(':')) return;
    let btn = p.querySelector(ROLL_BTN_SEL);
    if (!btn) {
      let el = strong;
      for (let i = 0; i < 6 && el && !btn; i++) {
        el = el.parentElement;
        if (el) btn = el.querySelector(ROLL_BTN_SEL);
      }
    }
    const anchor = btn || strong;
    if (anchor.parentNode.querySelector(':scope > .b20i-desc-btn, :scope > div > .b20i-desc-btn')) return;
    strong.dataset.b20iDone = '1';
    const b = document.createElement('button');
    b.className = 'b20i-desc-btn';
    b.textContent = '';
    b.title = 'Post "' + name + '" description to Roll20 chat';
    b.style.cssText = 'display:block;width:14px;height:14px;margin:0 0 2px 0;cursor:pointer;background:none;border:2px solid #2b6cb0;border-radius:3px;padding:0;';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      postDescriptionToRoll20(name, desc);
    });
    const wrap = document.createElement('div');
    wrap.className = 'b20i-desc-wrap';
    wrap.appendChild(b);
    const plain = p.textContent || '';
    const atk = plain.match(/([\w\s]+?)Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?\*?\s*([+-]?\d+)/i);
    const save = plain.match(/([A-Za-z]+)\s+Saving Throw:\s*DC\s*(\d+)/i);
    if (atk || save) {
      const bonus = atk ? atk[2] : null;
      const hitIdx = plain.search(/Hit:/i);
      const dmgText = (hitIdx >= 0 ? plain.slice(hitIdx) : plain);
      const rb = document.createElement('button');
      rb.className = 'b20i-atk-btn';
      rb.textContent = '';
      rb.title = atk ? 'Angriffswurf: ' + name + ' ' + bonus : 'Rettungswurf: ' + (save ? save[1] + ' DC ' + save[2] : '');
      rb.style.cssText = 'display:inline-block;width:14px;height:14px;margin:0 0 2px 4px;cursor:pointer;background:none;border:2px solid #c0392b;border-radius:3px;padding:0;vertical-align:middle;';
      rb.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        postAttackToRoll20(name, bonus, dmgText, save ? save[1] : null, save ? save[2] : null);
      });
      wrap.appendChild(rb);
    }
    const host = anchor.parentNode || strong.parentNode;
    host.insertBefore(wrap, anchor);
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
