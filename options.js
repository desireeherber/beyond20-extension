const textarea = document.getElementById('npcNames');
const saveButton = document.getElementById('save');
const status = document.getElementById('status');

browser.storage.sync.get({ npcNames: [] }).then((cfg) => {
  textarea.value = (cfg.npcNames || []).join('\n');
});

saveButton.addEventListener('click', () => {
  const npcNames = textarea.value.split('\n').map(s => s.trim()).filter(Boolean);
  browser.storage.sync.set({ npcNames }).then(() => {
    status.textContent = 'Saved.';
    setTimeout(() => { status.textContent = ''; }, 2000);
  });
});
