const LOGS = [];

function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch (e) {
    return String(value);
  }
}

function log(message, data) {
  const line = '[B20I] ' + message + (data !== undefined ? ' ' + safeStringify(data) : '');
  LOGS.push(new Date().toISOString() + ' ' + line);
  console.log(line);
}

function downloadLogs() {
  const blob = new Blob([LOGS.join('\n') + '\n'], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'b20i-debug-log.txt';
  (document.body || document.documentElement).appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

function stripHtml(text) {
  return String(text).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function escapeTemplate(text) {
  return String(text).replace(/\n/g, '&#13;').replace(/[{}()%@&?"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
}

function parseAttackBonus(desc) {
  const m = String(desc).match(/(?:Attack Roll|Spell Attack):\*?\s*([+-]?\d+)/i);
  return m ? m[1] : null;
}

function parseDamage(desc) {
  const out = [];
  const re = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+([A-Za-z]+)\s+damage/gi;
  let m;
  while ((m = re.exec(String(desc)))) {
    out.push({ roll: m[1].replace(/\s+/g, ''), type: m[2] });
  }
  return out;
}

function hookDamageButton(text) {
  let tries = 20;
  const iv = setInterval(() => {
    const cards = document.querySelectorAll('.message .sheet-rolltemplate-atkdmg, .message [class*="rolltemplate"], .message .rolltemplate');
    const card = cards[cards.length - 1];
    if (card && !card.querySelector('.b20i-dmg-btn')) {
      clearInterval(iv);
      const btn = document.createElement('a');
      btn.className = 'b20i-dmg-btn';
      btn.textContent = '🎲 Roll Damage';
      btn.href = '#';
      btn.style.cssText = 'display:inline-block;margin-top:4px;cursor:pointer;font-weight:bold;color:#2b6cb0;border:1px solid #2b6cb0;border-radius:3px;padding:1px 6px;';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        log('damage button clicked, posting: ' + text);
        posting = true;
        const ok = postPlainChat(text);
        posting = false;
        log('damage post result: ' + ok);
      });
      card.appendChild(btn);
      log('damage button attached to card');
    } else if (--tries <= 0) {
      clearInterval(iv);
      log('damage button NOT attached, cards found: ' + cards.length);
    }
  }, 300);
}

function buildChatText(name, monster, desc) {
  const bonus = parseAttackBonus(desc);
  const damages = parseDamage(desc);
  if (!bonus && damages.length === 0) {
    return '&{template:traits} {{name=' + escapeTemplate(name || '') +
      '}} {{source=' + escapeTemplate(monster) +
      '}} {{description=' + escapeTemplate(desc) + '}}';
  }
  const dmgRoll = damages.map((d) => d.roll).join('+');
  const rname = (dmgRoll && name) ? '[' + name + '](!b20i-dmg-roll)' : (name || '');
  let msg = '&{template:atkdmg} {{charname=' + escapeTemplate(monster) + '}} {{rname=' + rname + '}}';
  if (bonus) {
    const digits = bonus.replace(/^[+-]/, '');
    const sign = bonus.charAt(0) === '-' ? '-' : '+';
    msg += ' {{r1=[[1d20' + sign + digits + ']]}} {{attack=1}} {{normal=1}} {{mod=' + escapeTemplate(bonus) + '}}';
  }
  if (damages.length) {
    msg += ' {{damage=1}} {{dmg1flag=1}} {{dmg1=[[' + damages[0].roll + ']]}} {{dmg1type=' + damages[0].type + '}}';
    if (damages[1]) {
      msg += ' {{dmg2flag=1}} {{dmg2=[[' + damages[1].roll + ']]}} {{dmg2type=' + damages[1].type + '}}';
    }
  }
  msg += ' {{desc=' + escapeTemplate(desc) + '}}';
  return msg;
}

function descToMarkdown(html) {
  let t = String(html || '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]*>/g, '');
  t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return t.trim();
}

let npcNames = [];
let posting = false;

function isNpcData(d) {
  if (d.isMonster) return true;
  const src = String(d.attackSource || '').toLowerCase();
  if (src.indexOf('monster') !== -1 || src.indexOf('npc') !== -1) return true;
  const ctype = String(d.characterType || '').toLowerCase();
  if (ctype === 'monster' || ctype === 'vehicle') return true;
  const name = String(d.characterName || '').toLowerCase();
  return npcNames.some((n) => n.trim().toLowerCase() === name);
}

function postPlainChat(text) {
  const chat = document.getElementById('textchat-input');
  if (!chat) return false;
  const txt = chat.querySelector('textarea');
  const btn = chat.querySelector('button');
  if (!txt || !btn) return false;
  const old = txt.value;
  txt.value = text;
  btn.click();
  txt.value = old;
  return true;
}

browser.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.cmd === 'dumpLogs') {
    downloadLogs();
    return Promise.resolve(true);
  }
  if (msg.cmd === 'npcDescription') {
    const d = msg.data || {};
    log('roll info received:', d);
    if (isNpcData(d) && stripHtml(d.description || '')) {
      const monster = stripHtml(d.characterName || '');
      let desc = descToMarkdown(d.description || '');
      const entryName = stripHtml(d.name || '');
      if (entryName) {
        const esc = entryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        desc = desc.replace(new RegExp('^\\**\\s*' + esc + '\\s*\\**\\.?\\s*', 'i'), '');
      }
      const text = buildChatText(entryName, monster, desc);
      const dmgText = parseDamage(desc).length
        ? 'Damage: ' + parseDamage(desc).map((d) => '[[' + d.roll + ']] ' + d.type).join(', ')
        : null;
      log('posting NPC description for ' + d.name);
      setTimeout(() => {
        posting = true;
        const ok = postPlainChat(text);
        if (ok && dmgText) hookDamageButton(dmgText);
        posting = false;
        log('description post result: ' + ok + ' text: ' + text.slice(0, 200));
      }, 300);
    } else {
      log('skipped (not NPC or no description): ' + d.name);
    }
  }
});

log('content script loaded on ' + location.href);

browser.storage.local.get({ b20iActions: {} }).then((d) => {
  log('stored monster actions: ' + Object.keys(d.b20iActions || {}).length);
});

browser.storage.sync.get({ npcNames: [] }).then((cfg) => {
  npcNames = cfg.npcNames || [];
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.npcNames) {
    npcNames = changes.npcNames.newValue || [];
  }
});

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B20I active';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#060;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();
