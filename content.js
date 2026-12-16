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
