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
    const npc = isNpcData(d);
    const hasRoll = d.hasRoll !== undefined ? d.hasRoll : (d.hasAttackRoll || d.hasSaveDc || d.hasDamage);
    if (npc && hasRoll && stripHtml(d.description || '')) {
      log('scheduling NPC description post for ' + d.name);
      setTimeout(() => {
        posting = true;
        const ok = postPlainChat(stripHtml(d.description));
        posting = false;
        log('description post result: ' + ok);
      }, 800);
    } else if (npc) {
      log('NPC roll skipped (' + (!hasRoll ? 'no attack roll / save DC / damage' : 'no description') + '): ' + d.name);
    }
  }
});

log('content script loaded on ' + location.href);

browser.storage.local.get({ b20iActions: {} }).then((d) => {
  log('stored monster actions: ' + Object.keys(d.b20iActions || {}).length, Object.keys(d.b20iActions || {}).slice(0, 5));
});

const seenChatMessages = new Set();
const lastPostedAt = {};

function handleChatNode(node) {
  if (node.nodeType !== 1 || seenChatMessages.has(node)) return;
  if (!(node.matches && node.matches('.message'))) return;
  seenChatMessages.add(node);
  const text = node.textContent || '';
  log('chat message seen: ' + text.slice(0, 120));
  if (!text) return;
  browser.storage.local.get({ b20iActions: {} }).then((d) => {
    const actions = d.b20iActions || {};
    const norm = (s) => s.replace(/[–—]/g, '-').replace(/\s+/g, ' ');
    const normText = norm(text);
    for (const name of Object.keys(actions)) {
      if (normText.indexOf(norm(name)) !== -1) {
        if (node.querySelector('.b20i-desc-link')) return;
        log('chat message matches monster action "' + name + '"; adding description link');
        const link = document.createElement('a');
        link.className = 'b20i-desc-link';
        link.href = '#';
        link.textContent = '[show description]';
        link.style.cssText = 'margin-left:6px;font-size:11px;color:#4a7;cursor:pointer;';
        link.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (lastPostedAt[name] && Date.now() - lastPostedAt[name] < 3000) return;
          lastPostedAt[name] = Date.now();
          posting = true;
          const ok = postPlainChat(actions[name]);
          posting = false;
          log('description post result: ' + ok);
        });
        node.appendChild(link);
        return;
      }
    }
  });
}

const chatObserver = new MutationObserver((mutations) => {
  for (const m of mutations) {
    m.addedNodes.forEach((node) => {
      if (node.nodeType !== 1) return;
      handleChatNode(node);
      if (node.querySelectorAll) node.querySelectorAll('.message').forEach(handleChatNode);
    });
  }
});
chatObserver.observe(document.documentElement, { childList: true, subtree: true });

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B20I active';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#060;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();

browser.storage.sync.get({ npcNames: [] }).then((cfg) => {
  npcNames = cfg.npcNames || [];
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.npcNames) {
    npcNames = changes.npcNames.newValue || [];
  }
});
