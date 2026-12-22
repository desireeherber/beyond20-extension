browser.runtime.onMessage.addListener((msg) => {
  console.log('[B20I-BG] runtime message:', JSON.stringify(msg).slice(0, 300));
  if (!msg || (msg.cmd !== 'npcDescription' && msg.cmd !== 'npcAttack' && msg.cmd !== 'npcCrit')) return;
  browser.tabs.query({ url: 'https://*.roll20.net/*' }).then((tabs) => {
    console.log('[B20I-BG] forwarding to ' + tabs.length + ' roll20 tab(s)');
    for (const tab of tabs) {
      browser.tabs.sendMessage(tab.id, msg).then(
        () => console.log('[B20I-BG] delivered to tab ' + tab.id),
        (err) => console.log('[B20I-BG] delivery to tab ' + tab.id + ' failed: ' + err)
      );
    }
  });
});
console.log('[B20I-BG] background loaded');
