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

function escapeRoll20(text) {
  return String(text).replace(/[\n\[\]{}()%@&?"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function descToMarkdown(html) {
  let t = String(html || '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, '*$2*');
  t = t.replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, '**$2**');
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
      if (entryName && desc.indexOf(entryName) === 0) {
        desc = desc.slice(entryName.length).replace(/^[.\s]+/, '');
      }
      const text = '&{template:traits} {{name=' + escapeRoll20(d.name || '') +
        '}} {{source=' + escapeRoll20(monster) +
        '}} {{description=' + escapeRoll20(desc) + '}}';
      log('posting NPC description for ' + d.name);
      setTimeout(() => {
        posting = true;
        const ok = postPlainChat(text);
        posting = false;
        log('description post result: ' + ok + ' text: ' + text.slice(0, 200));
      }, 300);
    } else {
      log('skipped (not NPC or no description): ' + d.name);
    }
  }
});

log('content script loaded on ' + location.href);

(function blueCardBorder() {
  const st = document.createElement('style');
  st.textContent = '.sheet-rolltemplate-traits, .rolltemplate-traits { border: 2px solid #2b6cb0 !important; border-left: 6px solid #2b6cb0 !important; }';
  (document.head || document.documentElement).appendChild(st);
})();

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
