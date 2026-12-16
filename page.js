(() => {
  const CONFIG_FLAG = '__b20iConfig';
  const ROLL_FLAG = '__b20iRoll';
  const DUMP_FLAG = '__b20iDump';

  const state = {
    npcNames: [],
    pending: null,
    posting: false
  };

  const LOGS = [];

  function safeStringify(value) {
    try {
      return JSON.stringify(value);
    } catch (e) {
      try {
        return JSON.stringify(JSON.parse(JSON.stringify(value)));
      } catch (e2) {
        return String(value);
      }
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

  function escapeMacro(text) {
    return String(text).replace(/[\n\[\]{}()%@&?"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
  }

  function isNpcName(name) {
    const n = String(name || '').toLowerCase();
    return state.npcNames.some((entry) => entry.trim().toLowerCase() === n);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data[CONFIG_FLAG]) {
      state.npcNames = Array.isArray(data.npcNames) ? data.npcNames : [];
      return;
    }

    if (data[DUMP_FLAG]) {
      downloadLogs();
      return;
    }

    if (data[ROLL_FLAG]) {
      const name = data.characterName || '';
      const src = String(data.attackSource || '').toLowerCase();
      const ctype = String(data.characterType || '').toLowerCase();
      const npc = src.indexOf('monster') !== -1 || src.indexOf('npc') !== -1 ||
        ctype === 'monster' || ctype === 'vehicle' || isNpcName(name);
      log('roll request:', {
        name: data.name,
        type: data.type,
        attackSource: data.attackSource,
        character: name,
        npc: npc
      });
      const hasRoll = data.hasAttackRoll || data.hasSaveDc || data.hasDamage;
      if (npc && data.description && hasRoll) {
        state.pending = { characterName: name, description: stripHtml(data.description) };
        log('pending NPC modification for ' + name);
      } else if (npc) {
        log('NPC message skipped (' + (!data.description ? 'no description field' : 'no attack roll / save DC / damage, description already in template') + '): ' + data.name);
      }
      return;
    }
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
    const chat = document.getElementById('textchat-input');
    if (!chat) return false;
    const txt = chat.querySelector('textarea');
    const btn = chat.querySelector('button');
    if (!txt || !btn) return false;

    document.addEventListener('click', (event) => {
      try {
        if (state.posting) return;
        if (!event.target || !chat.contains(event.target)) return;
        const p = state.pending;
        if (!p) return;
        state.pending = null;
        log('original NPC message sending for ' + p.characterName + '; scheduling plain-text description message');
        setTimeout(() => {
          state.posting = true;
          const ok = postPlainChat(p.description);
          state.posting = false;
          log(ok ? 'description message posted for ' + p.characterName : 'failed to post description message (chat input not found)');
        }, 400);
      } catch (e) {
        log('chat trap error: ' + e);
      }
    }, true);

    log('chat trap installed');
    return true;
  }

  function tryInstallChatTrap() {
    if (installChatTrap()) return;
    const observer = new MutationObserver(() => {
      if (installChatTrap()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  log('page script loaded on ' + location.href);
  tryInstallChatTrap();
})();
