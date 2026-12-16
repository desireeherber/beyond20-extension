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
let pending = null;
let posting = false;
let trapInstalled = false;

function isNpc(msg) {
  const src = String(msg['attack-source'] || '').toLowerCase();
  if (src.indexOf('monster') !== -1 || src.indexOf('npc') !== -1) return true;
  const ctype = String((msg.character && msg.character.type) || '').toLowerCase();
  if (ctype === 'monster' || ctype === 'vehicle') return true;
  const name = String((msg.character && msg.character.name) || '').toLowerCase();
  return npcNames.some((n) => n.trim().toLowerCase() === name);
}

function handleRollRequest(msg) {
  const name = (msg.character && msg.character.name) || '';
  const npc = isNpc(msg);
  const hasRoll = !!(msg.rollAttack && msg['to-hit'] !== undefined) ||
    msg['save-dc'] !== undefined ||
    (Array.isArray(msg.damages) && msg.damages.length > 0);
  log('roll request:', {
    name: msg.name,
    type: msg.type,
    attackSource: msg['attack-source'],
    character: name,
    npc: npc,
    hasRoll: hasRoll
  });
  pending = { characterName: name, description: 'DUPLICATE: ' + (msg.name || msg.type || 'roll') };
  log('pending duplicate for ' + (msg.name || msg.type));
  setTimeout(() => {
    posting = true;
    const chat = document.getElementById('textchat-input');
    log('chat input present: ' + !!chat + ', textarea: ' + !!(chat && chat.querySelector('textarea')) + ', button: ' + !!(chat && chat.querySelector('button')));
    const ok = postPlainChat(pending ? pending.description : 'DUPLICATE');
    posting = false;
    log('direct duplicate post result: ' + ok);
    pending = null;
  }, 1500);
}

browser.runtime.onMessage.addListener((msg) => {
  log('runtime message:', safeStringify(msg).slice(0, 200));
  if (!msg || typeof msg !== 'object') return;
  if (msg.cmd === 'dumpLogs') {
    downloadLogs();
    return Promise.resolve(true);
  }
  if (msg.action === 'roll') handleRollRequest(msg);
});

['RenderedRoll', 'UpdateHP', 'UpdateCombat', 'UpdateConditions', 'disconnect'].forEach((name) => {
  document.addEventListener('Beyond20_' + name, (event) => {
    log('custom event Beyond20_' + name + ':', safeStringify(event.detail).slice(0, 300));
    if (name === 'RenderedRoll' && event.detail && event.detail[0] && event.detail[0].request) {
      handleRollRequest(event.detail[0].request);
    }
  });
});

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

function installChatTrap() {
  if (trapInstalled) return;
  const chat = document.getElementById('textchat-input');
  if (!chat || !chat.querySelector('textarea') || !chat.querySelector('button')) return;
  document.addEventListener('click', (event) => {
    try {
      if (posting) return;
      if (!event.target || !chat.contains(event.target)) return;
      if (!pending) return;
      const p = pending;
      pending = null;
      log('original NPC message sending for ' + p.characterName + '; scheduling plain-text description message');
      setTimeout(() => {
        posting = true;
        const ok = postPlainChat(p.description);
        posting = false;
        log(ok ? 'description message posted for ' + p.characterName : 'failed to post description message (chat input not found)');
      }, 400);
    } catch (e) {
      log('chat trap error: ' + e);
    }
  }, true);
  trapInstalled = true;
  log('chat trap installed');
}

log('content script loaded on ' + location.href);

const trapInterval = setInterval(() => {
  installChatTrap();
  if (trapInstalled) clearInterval(trapInterval);
}, 500);

const processedMessages = new Set();

function handleNewChatMessage(node) {
  if (processedMessages.has(node)) return;
  processedMessages.add(node);
  const text = node.textContent || '';
  if (!text) return;
  browser.storage.local.get({ b20iActions: {} }).then((d) => {
    const actions = d.b20iActions || {};
    for (const name of Object.keys(actions)) {
      if (text.indexOf(name) !== -1) {
        log('chat message matches monster action "' + name + '"; posting description');
        setTimeout(() => {
          posting = true;
          const ok = postPlainChat(actions[name]);
          posting = false;
          log('description post result: ' + ok);
        }, 400);
        return;
      }
    }
  });
}

function installChatObserver() {
  const logEl = document.querySelector('#chatlog') || document.querySelector('.chatlog');
  if (!logEl) return false;
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches && node.matches('.message')) handleNewChatMessage(node);
        if (node.querySelectorAll) node.querySelectorAll('.message').forEach(handleNewChatMessage);
      });
    }
  });
  observer.observe(logEl, { childList: true, subtree: true });
  log('chat observer installed');
  return true;
}

const observerInterval = setInterval(() => {
  if (installChatObserver()) clearInterval(observerInterval);
}, 500);

browser.storage.sync.get({ npcNames: [] }).then((cfg) => {
  npcNames = cfg.npcNames || [];
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.npcNames) {
    npcNames = changes.npcNames.newValue || [];
  }
});
