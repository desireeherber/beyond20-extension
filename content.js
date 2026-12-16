function injectPageScript() {
  const script = document.createElement('script');
  script.src = browser.runtime.getURL('page.js');
  script.async = false;
  (document.documentElement || document.head || document).appendChild(script);
  script.remove();
}

function relayConfig(cfg) {
  window.postMessage({ __b20iConfig: true, npcNames: cfg.npcNames || [] }, '*');
}

injectPageScript();

browser.storage.sync.get({ npcNames: [] }).then(relayConfig);

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.npcNames) {
    relayConfig({ npcNames: changes.npcNames.newValue || [] });
  }
});

browser.runtime.onMessage.addListener((msg) => {
  if (msg && msg.cmd === 'dumpLogs') {
    window.postMessage({ __b20iDump: true }, '*');
    return Promise.resolve(true);
  }
  if (msg && msg.action === 'roll') {
    window.postMessage({
      __b20iRoll: true,
      name: msg.name,
      type: msg.type,
      attackSource: msg['attack-source'] || '',
      characterName: (msg.character && msg.character.name) || '',
      characterType: (msg.character && msg.character.type) || '',
      description: typeof msg.description === 'string' ? msg.description : '',
      hasAttackRoll: !!(msg.rollAttack && msg['to-hit'] !== undefined),
      hasSaveDc: msg['save-dc'] !== undefined,
      hasDamage: Array.isArray(msg.damages) && msg.damages.length > 0
    }, '*');
    return Promise.resolve(true);
  }
});
