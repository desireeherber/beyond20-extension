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

const EXPORT_PREFIXES = ['b20i-edits|', 'b20i-custom|', 'b20i-cspells|'];

async function collectAll(area) {
  const out = {};
  const all = await area.get(null);
  Object.keys(all).forEach((k) => {
    if (EXPORT_PREFIXES.some((p) => k.indexOf(p) === 0)) out[k] = all[k];
  });
  return out;
}

document.getElementById('exportEdits').addEventListener('click', async () => {
  status.textContent = 'Exporting…';
  const data = {};
  Object.assign(data, await collectAll(browser.storage.sync));
  Object.assign(data, await collectAll(browser.storage.local));
  const blob = new Blob([JSON.stringify({ app: 'b2r20mr', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'b2r20mr-edits-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
  status.textContent = 'Exported ' + Object.keys(data).length + ' entries.';
  setTimeout(() => { status.textContent = ''; }, 3000);
});

document.getElementById('importEdits').addEventListener('click', () => {
  document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  if (!f) return;
  status.textContent = 'Importing…';
  try {
    const json = JSON.parse(await f.text());
    const data = (json && json.data) ? json.data : json;
    const keys = Object.keys(data).filter((k) => EXPORT_PREFIXES.some((p) => k.indexOf(p) === 0));
    if (!keys.length) throw new Error('No matching keys found.');
    await browser.storage.sync.set(Object.fromEntries(keys.map((k) => [k, data[k]])));
    await browser.storage.local.set(Object.fromEntries(keys.map((k) => [k, data[k]])));
    status.textContent = 'Imported ' + keys.length + ' entries. Reload monster sheets to apply.';
  } catch (e) {
    status.textContent = 'Import failed: ' + e.message;
  }
  ev.target.value = '';
});

document.getElementById('copyEdits').addEventListener('click', async () => {
  status.textContent = 'Copying…';
  const data = {};
  Object.assign(data, await collectAll(browser.storage.sync));
  Object.assign(data, await collectAll(browser.storage.local));
  const payload = JSON.stringify({ app: 'b2r20mr', version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
  try {
    await navigator.clipboard.writeText(payload);
    status.textContent = 'Copied ' + Object.keys(data).length + ' entries to clipboard.';
  } catch (e) {
    status.textContent = 'Clipboard failed: ' + e.message;
  }
  setTimeout(() => { status.textContent = ''; }, 3000);
});
