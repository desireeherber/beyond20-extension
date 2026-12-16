(() => {
  const MODIFIED_FLAG = '__b20iModified';
  const CONFIG_FLAG = '__b20iConfig';

  const state = {
    npcNames: []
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

  function isBeyond20Roll(data) {
    if (!data || typeof data !== 'object') return false;
    if (data[MODIFIED_FLAG] || data[CONFIG_FLAG]) return false;
    if (data.action === 'roll' && ('roll' in data || 'name' in data)) return true;
    const type = typeof data.type === 'string' ? data.type.toLowerCase() : '';
    if (type.indexOf('beyond20') !== -1) return true;
    if (typeof data.source === 'string' && data.source.toLowerCase() === 'beyond20') return true;
    if (data.b20 === true) return true;
    return false;
  }

  function characterName(data) {
    const c = data.character;
    if (c && typeof c === 'object' && typeof c.name === 'string') return c.name;
    if (typeof data.sender === 'string') return data.sender;
    return '';
  }

  function isNpcSheet(data) {
    const src = String(data['attack-source'] || '').toLowerCase();
    if (src.indexOf('monster') !== -1 || src.indexOf('npc') !== -1) return true;
    const c = data.character;
    if (c && typeof c === 'object') {
      const t = String(c.type || c.sheetType || '').toLowerCase();
      if (t === 'npc' || t === 'monster') return true;
    }
    if (data.npc === true || data.isNpc === true) return true;
    const name = characterName(data) || (typeof data.name === 'string' ? data.name : '');
    return state.npcNames.some(n => n.trim().toLowerCase() === name.toLowerCase());
  }

  function stripHtml(text) {
    return text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  }

  function extractDescription(data) {
    const candidates = [
      data.description,
      data.desc,
      data.snippet,
      data.preview,
      data.text,
      data.ability && data.ability.description,
      data.spell && data.spell.description,
      data.item && data.item.description,
      data.character && data.character.description
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && stripHtml(c)) return stripHtml(c);
      if (c && typeof c === 'object') {
        const inner = typeof c.text === 'string' ? c.text : (typeof c.value === 'string' ? c.value : '');
        if (stripHtml(inner)) return stripHtml(inner);
      }
    }
    return '';
  }

  function formatRoll(data) {
    const name = characterName(data) || 'Unknown';
    const ability = typeof data.name === 'string' ? data.name : '';
    const roll = data.roll !== undefined ? data.roll : (data.message || '');
    const description = extractDescription(data);
    let out = '[INTERCEPTED] ' + name + (ability ? ' — ' + ability : '') + ' — ' + roll;
    if (description) out += '\n\nDescription: ' + description;
    return out;
  }

  function modifyRoll(data) {
    const modified = JSON.parse(JSON.stringify(data));
    modified[MODIFIED_FLAG] = true;
    if (typeof modified.roll === 'string') modified.roll = formatRoll(modified);
    if (typeof modified.message === 'string') modified.message = formatRoll(modified);
    return modified;
  }

  log('page script loaded on ' + location.href);

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;

    if (data && typeof data === 'object' && (data.type || data.action)) {
      log('message event:', { type: data.type, action: data.action, keys: Object.keys(data).slice(0, 12) });
    }

    if (data && data[CONFIG_FLAG]) {
      state.npcNames = Array.isArray(data.npcNames) ? data.npcNames : [];
      return;
    }

    if (data && data.__b20iDump) {
      downloadLogs();
      return;
    }

    if (!isBeyond20Roll(data)) return;

    log('Beyond20 message seen:', data);

    if (!isNpcSheet(data)) {
      log('PC sheet roll, forwarding unchanged:', characterName(data));
      return;
    }

    log('NPC sheet roll, intercepting:', characterName(data));
    event.stopImmediatePropagation();
    event.preventDefault();
    window.postMessage(modifyRoll(data), '*');
  }, true);
})();
