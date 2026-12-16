(() => {
  const MODIFIED_FLAG = '__b20iModified';
  const CONFIG_FLAG = '__b20iConfig';

  const state = {
    npcNames: []
  };

  function isBeyond20Roll(data) {
    if (!data || typeof data !== 'object') return false;
    if (data[MODIFIED_FLAG] || data[CONFIG_FLAG]) return false;
    const type = typeof data.type === 'string' ? data.type : '';
    return type.indexOf('Beyond20') === 0 || data.source === 'Beyond20' || data.b20 === true;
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

  function formatRoll(data) {
    const name = characterName(data) || 'Unknown';
    const roll = data.roll !== undefined ? data.roll : (data.message || '');
    return '[INTERCEPTED] ' + name + ' rolled: ' + roll;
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

    if (!isNpcSheet(data)) return;

    event.stopImmediatePropagation();
    event.preventDefault();
    window.postMessage(modifyRoll(data), '*');
  }, true);
})();
