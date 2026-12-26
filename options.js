const textarea = document.getElementById('npcNames');
const saveButton = document.getElementById('save');
const status = document.getElementById('status');
const use5eAttack = document.getElementById('use5eAttack');

browser.storage.sync.get({ npcNames: [], use5eAttack: false }).then((cfg) => {
  textarea.value = (cfg.npcNames || []).join('\n');
  use5eAttack.checked = !!cfg.use5eAttack;
});

saveButton.addEventListener('click', () => {
  const npcNames = textarea.value.split('\n').map(s => s.trim()).filter(Boolean);
  browser.storage.sync.set({ npcNames, use5eAttack: use5eAttack.checked }).then(() => {
    status.textContent = 'Saved.';
    setTimeout(() => { status.textContent = ''; }, 2000);
  });
});

document.getElementById('dump').addEventListener('click', async () => {
  status.textContent = 'Requesting log…';
  try {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tabs.length) throw new Error('No active tab.');
    await browser.tabs.sendMessage(tabs[0].id, { cmd: 'dumpLogs' });
    status.textContent = 'Log download started in the Roll20 tab.';
  } catch (e) {
    status.textContent = 'Failed: make sure the active tab is a Roll20 campaign with the add-on loaded.';
  }
});
