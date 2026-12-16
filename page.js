(() => {
  const MODIFIED_FLAG = '__b20iModified';
  const CONFIG_FLAG = '__b20iConfig';

  const state = {
    npcNames: []
  };

  function isBeyond20Roll(data) {
    if (!data || typeof data !== 'object') return false;
    if (data[MODIFIED_FLAG] || data[CONFIG_FLAG]) return false;
    const type = typeof data.type === 'string' ? data.type.toLowerCase() : '';
    if (type.indexOf('beyond20') !== -1) return true;
    if (typeof data.source === 'string' && data.source.toLowerCase() === 'beyond20') return true;
    if (data.b20 === true) return true;
    try {
      return JSON.stringify(data).toLowerCase().indexOf('beyond20') !== -1;
    } catch (e) {
      return false;
    }
  }

  function characterName(data) {
    const c = data.character;
    if (c && typeof c === 'object' && typeof c.name === 'string') return c.name;
    if (typeof data.sender === 'string') return data.sender;
    return '';
  }

  function isNpcSheet(data) {
    const c = data.character;
    if (c && typeof c === 'object') {
      const t = String(c.type || c.sheetType || '').toLowerCase();
      if (t === 'npc' || t === 'monster') return true;
    }
    if (data.npc === true || data.isNpc === true) return true;
    const name = characterName(data);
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
    const roll = data.roll !== undefined ? data.roll : (data.message || '');
    const description = extractDescription(data);
    let out = '[INTERCEPTED] ' + name + ' — ' + roll;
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

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;

    if (data && data[CONFIG_FLAG]) {
      state.npcNames = Array.isArray(data.npcNames) ? data.npcNames : [];
      return;
    }

    if (!isBeyond20Roll(data)) return;

    console.log('[B20I] Beyond20 message seen:', JSON.parse(JSON.stringify(data)));

    if (!isNpcSheet(data)) {
      console.log('[B20I] PC sheet roll, forwarding unchanged:', characterName(data));
      return;
    }

    console.log('[B20I] NPC sheet roll, intercepting:', characterName(data));
    event.stopImmediatePropagation();
    event.preventDefault();
    window.postMessage(modifyRoll(data), '*');
  }, true);
})();
