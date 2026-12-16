browser.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.cmd !== 'npcDescription') return;
  browser.tabs.query({ url: 'https://*.roll20.net/*' }).then((tabs) => {
    for (const tab of tabs) {
      browser.tabs.sendMessage(tab.id, msg).catch(() => {});
    }
  });
});
