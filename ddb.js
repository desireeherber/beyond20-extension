function norm(s) {
  return String(s || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').toLowerCase();
}

function stripHtml(text) {
  let s = String(text || '').replace(/<[^>]*>/g, '');
  s = s.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)));
  s = s.replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)));
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");
  return s.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function postDescriptionToRoll20(name, description, whisper) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  console.log('[B20I] desc button clicked for ' + name);
  browser.runtime.sendMessage({
    cmd: 'npcDescription',
    data: {
      name: name,
      characterName: monster.trim(),
      description: description,
      isMonster: location.pathname.indexOf('/monsters/') !== -1,
      whisper: !!whisper,
      postNow: true
    }
  }).catch(() => {});
}

const ROLL_BTN_SEL = '.ct-beyond20-roll, .ct-beyond20-roll-display, .ct-beyond20-custom-roll-button, .ct-beyond20-spell-icon, .ct-beyond20-custom-roll';

function parseSaveInfo(plain) {
  let m = String(plain).match(/([A-Za-z]+)\s+Saving Throw:\s*DC\s*(\d+)/i);
  if (m) return { attr: m[1], dc: m[2] };
  m = String(plain).match(/DC\s*(\d+)\s*([A-Za-z]+)\s+saving throw/i);
  if (m) return { attr: m[2], dc: m[1] };
  return null;
}

function parseDamageParts(text) {
  const out = [];
  const re = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\)?\s*(?:([A-Za-z]+)\s+)?damage/gi;
  let m;
  const seen = new Set();
  while ((m = re.exec(String(text)))) {
    const entry = { roll: m[1].replace(/\s+/g, ''), type: (m[2] || '').toLowerCase() };
    const k = entry.roll + '|' + entry.type;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(entry);
  }
  return out;
}

function trailingDesc(text) {
  const re = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\)?\s*([A-Za-z]+)\s+damage/gi;
  let last = null;
  let m;
  while ((m = re.exec(String(text)))) last = m;
  if (!last) return String(text || '');
  return String(text).slice(last.index + last[0].length).replace(/^[\s,.;]+/, '').trim();
}

function storeKey(name) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  return 'b20i-ovr|' + monster.trim() + '|' + name;
}

async function loadOverrides(key) {
  try {
    if (browser.storage.session) {
      const r = await browser.storage.session.get(key);
      return r[key] || null;
    }
  } catch (e) {}
  return (window.__b20iOvr && window.__b20iOvr[key]) || null;
}

async function saveOverrides(key, val) {
  try {
    if (browser.storage.session) { await browser.storage.session.set({ [key]: val }); return; }
  } catch (e) {}
  window.__b20iOvr = window.__b20iOvr || {};
  window.__b20iOvr[key] = val;
}

function openRollDialog(opts) {
  const key = storeKey(opts.name);
  loadOverrides(key).then((saved) => {
    if (saved) {
      if (saved.bonus !== undefined && saved.bonus !== null) opts.bonus = saved.bonus;
      if (saved.saveDc) { opts.saveDc = saved.saveDc; opts.saveAttr = saved.saveAttr || opts.saveAttr; }
      if (saved.damages && saved.damages.length && opts.desc) { const dt = String(opts.desc); const f = saved.damages.filter((d) => (d.roll && dt.replace(/\s+/g, '').includes(d.roll)) || (d.type && new RegExp(d.type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(dt))); if (f.length) opts.damages = f; }
    if (saved.extraMod) opts.extraMod = saved.extraMod;
    if (saved.crit) opts.crit = saved.crit;
    if (saved.adv) opts.adv = saved.adv;
    if (saved.whisper) opts.whisper = saved.whisper;
    }
    if (opts.desc) {
      const dt = String(opts.desc);
      opts.damages = (opts.damages || []).filter((d) => {
        if (d.roll && dt.replace(/\s+/g, '').includes(d.roll.replace(/\s+/g, ''))) return true;
        if (d.type && new RegExp(d.type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(dt)) return true;
        return false;
      });
    }
    renderDialog(opts, key);
  });
}

function renderDialog(opts, key) {
  const old = document.getElementById('b20i-roll-dialog');
  if (old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'b20i-roll-dialog';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:320px;font:14px sans-serif;border:2px solid #c0392b;';
  let html = '<div style="font-weight:bold;font-size:16px;margin-bottom:10px;">' + opts.title + '</div>';
  if (opts.bonus !== null && opts.bonus !== undefined) {
    const normBonus = String(opts.bonus).replace(/^\+/, '');
    html += '<div style="margin-bottom:8px;">To-hit bonus: <select id="b20i-bonus">';
    for (let i = -5; i <= 30; i++) {
      html += '<option value="' + i + '"' + (String(i) === normBonus ? ' selected' : '') + '>' + (i >= 0 ? '+' : '') + i + '</option>';
    }
    html += '</select> Extra mod: <input id="b20i-extramod" value="' + (opts.extraMod || '') + '" placeholder="e.g. 1d4 or -2" style="width:80px;background:#000;color:#eee;border:1px solid #666;"> Crit threshold: <input id="b20i-crit" type="number" value="' + (opts.crit || 20) + '" style="width:55px;background:#000;color:#eee;border:1px solid #666;"></div>';
    html += '<div style="margin-bottom:8px;">Roll: <select id="b20i-adv"><option value="normal"' + (!opts.adv || opts.adv === 'normal' ? ' selected' : '') + '>Normal</option><option value="adv"' + (opts.adv === 'adv' ? ' selected' : '') + '>Advantage</option><option value="dis"' + (opts.adv === 'dis' ? ' selected' : '') + '>Disadvantage</option></select> <label><input type="checkbox" id="b20i-whisper"' + (opts.whisper ? ' checked' : '') + '> Whisper to GM</label></div>';
  }
  if (opts.saveDc) {
    html += '<div style="margin-bottom:8px;">Save: ' + opts.saveAttr + ' DC <input id="b20i-dc" type="number" value="' + opts.saveDc + '" style="width:70px;background:#000;color:#eee;border:1px solid #666;"> Extra mod: <input id="b20i-extramod" value="' + (opts.extraMod || '') + '" placeholder="e.g. 1d4" style="width:80px;background:#000;color:#eee;border:1px solid #666;"></div>';
  }
  html += '<div style="margin-bottom:8px;">Damage:</div>';
  opts.damages.forEach((d, i) => {
    html += '<div style="margin-bottom:4px;"><input class="b20i-dmg-roll" data-i="' + i + '" value="' + d.roll + '" style="width:90px;background:#000;color:#eee;border:1px solid #666;"> <input class="b20i-dmg-type" data-i="' + i + '" value="' + d.type + '" style="width:110px;background:#000;color:#eee;border:1px solid #666;"></div>';
  });
  html += '<div style="margin-top:12px;text-align:right;"><button id="b20i-cancel" style="margin-right:8px;">Cancel</button><button id="b20i-send" style="background:#c0392b;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;">Send to Roll20</button></div>';
  box.innerHTML = html;
  ov.appendChild(box);
  document.body.appendChild(ov);
  ov.querySelector('#b20i-cancel').addEventListener('click', () => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  ov.querySelector('#b20i-send').addEventListener('click', () => {
    const bonus = ov.querySelector('#b20i-bonus') ? ov.querySelector('#b20i-bonus').value : null;
    const dc = ov.querySelector('#b20i-dc') ? ov.querySelector('#b20i-dc').value : null;
    const extraMod = (ov.querySelector('#b20i-extramod') || {}).value || '';
    const crit = (ov.querySelector('#b20i-crit') || {}).value || '20';
    const adv = (ov.querySelector('#b20i-adv') || {}).value || 'normal';
    const whisper = !!(ov.querySelector('#b20i-whisper') || {}).checked;
    const plainDesc = opts.desc || '';
    let patchedDesc = plainDesc;
    if (dc && /DC\s*\d+/i.test(patchedDesc)) {
      patchedDesc = patchedDesc.replace(/DC\s*\d+/i, 'DC ' + dc);
    }
    if (bonus !== null && bonus !== undefined && /(Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?)\*?\s*[+-]?\d+/i.test(patchedDesc)) {
      const norm = String(bonus).replace(/^\+/, '');
      patchedDesc = patchedDesc.replace(/(Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?)\*?\s*[+-]?\d+/i, '$1' + (Number(norm) >= 0 ? '+' : '') + norm);
    }
    const damages = opts.damages.map((d, i) => ({
      roll: (ov.querySelector('.b20i-dmg-roll[data-i="' + i + '"]') || {}).value || d.roll,
      type: (ov.querySelector('.b20i-dmg-type[data-i="' + i + '"]') || {}).value || d.type
    }));
    damages.forEach((d, i) => {
      const oldRoll = opts.damages[i] ? opts.damages[i].roll : null;
      if (oldRoll && d.roll !== oldRoll) {
        patchedDesc = patchedDesc.split(oldRoll.replace(/\s+/g, '')).join(d.roll);
        patchedDesc = patchedDesc.split(oldRoll).join(d.roll);
      }
    });
    saveOverrides(key, { bonus: bonus, saveAttr: opts.saveAttr, saveDc: dc, damages: damages, extraMod: extraMod, crit: crit, adv: adv, whisper: whisper });
    ov.remove();
    postAttackToRoll20(opts.name, bonus, opts.saveAttr, dc, damages, extraMod, crit, adv, whisper, patchedDesc);
  });
}

function postAttackToRoll20(name, bonus, saveAttr, saveDc, damages, extraMod, crit, adv, whisper, description, spellMeta) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  browser.runtime.sendMessage({
    cmd: 'npcAttack',
    data: {
      name: name,
      characterName: monster.trim(),
      bonus: bonus,
      saveAttr: saveAttr || null,
      saveDc: saveDc || null,
      damages: damages || [],
      extraMod: extraMod || '',
      crit: crit || '20',
      adv: adv || 'normal',
      whisper: !!whisper,
      description: description || '',
      attackType: (spellMeta && spellMeta.attackType) || (saveAttr ? 'save' : (bonus ? 'attack' : 'none')),
      level: (spellMeta && spellMeta.level) || '',
      school: (spellMeta && spellMeta.school) || '',
      castingTime: (spellMeta && spellMeta.castingTime) || '',
      range: (spellMeta && spellMeta.range) || '',
      components: (spellMeta && spellMeta.components) || '',
      duration: (spellMeta && spellMeta.duration) || '',
      athigherlevels: (spellMeta && spellMeta.athigherlevels) || '',
      postNow: true
    }
  }).catch(() => {});
}

function openDescDialog(name, descHtml) {  const key = storeKey(name);
  const plain = stripHtml(descHtml);
  const dcMatch = plain.match(/DC\s*(\d+)/i);
  const atk = plain.match(/([\w\s]+?)Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?\*?\s*([+-]?\d+)/i);
  const saveM = parseSaveInfo(plain);
  const save = saveM ? [saveM.attr + ' Saving Throw: DC ' + saveM.dc, saveM.attr, saveM.dc] : null;
  const damages = parseDamageParts(plain);
  loadOverrides(key).then((saved) => {
    const o = saved || {};
    if (atk && o.bonus !== undefined && o.bonus !== null) { /* keep stored */ }
    if (dcMatch && o.dc) o.dc = o.dc; else if (dcMatch) o.dc = dcMatch[1];
    if (save && o.saveDc) o.saveDc = o.saveDc; else if (save) { o.saveDc = save[2]; o.saveAttr = save[1]; }
    if (o.damages) damages.length = 0, o.damages.forEach((d) => damages.push(d));
    const old = document.getElementById('b20i-roll-dialog');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'b20i-roll-dialog';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:320px;font:14px sans-serif;border:2px solid #2b6cb0;';
    let html = '<div style="font-weight:bold;font-size:16px;margin-bottom:10px;">' + name + ' (Description)</div>';
    if (atk) {
      const normBonus = String(o.bonus || atk[2]).replace(/^\+/, '');
      html += '<div style="margin-bottom:8px;">To-hit bonus: <select id="b20i-bonus">';
      for (let i = -5; i <= 30; i++) {
        html += '<option value="' + i + '"' + (String(i) === normBonus ? ' selected' : '') + '>' + (i >= 0 ? '+' : '') + i + '</option>';
      }
      html += '</select> Crit threshold: <input id="b20i-crit" type="number" value="' + (o.crit || 20) + '" style="width:55px;background:#000;color:#eee;border:1px solid #666;"></div>';
    }
    if (dcMatch || save) {
      html += '<div style="margin-bottom:8px;">DC' + (save ? ' (' + (o.saveAttr || save[1]) + ' Save)' : '') + ': <input id="b20i-dc" type="number" value="' + (o.dc || o.saveDc || (dcMatch ? dcMatch[1] : (save ? save[2] : 20))) + '" style="width:70px;background:#000;color:#eee;border:1px solid #666;"></div>';
    }
    if (damages.length) {
      html += '<div style="margin-bottom:8px;">Damage:</div>';
      damages.forEach((d, i) => {
        html += '<div style="margin-bottom:4px;"><input class="b20i-dmg-roll" data-i="' + i + '" value="' + d.roll + '" style="width:90px;background:#000;color:#eee;border:1px solid #666;"> <input class="b20i-dmg-type" data-i="' + i + '" value="' + d.type + '" style="width:110px;background:#000;color:#eee;border:1px solid #666;"></div>';
      });
    }
    html += '<div style="margin-bottom:8px;"><label><input type="checkbox" id="b20i-whisper"' + (o.whisper ? ' checked' : '') + '> Whisper to GM</label></div>';
    html += '<div style="margin-top:12px;text-align:right;"><button id="b20i-cancel" style="margin-right:8px;">Cancel</button><button id="b20i-send" style="background:#2b6cb0;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;">Send to Roll20</button></div>';
    box.innerHTML = html;
    ov.appendChild(box);
    document.body.appendChild(ov);
    ov.querySelector('#b20i-cancel').addEventListener('click', () => ov.remove());
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    ov.querySelector('#b20i-send').addEventListener('click', () => {
      const bonus = ov.querySelector('#b20i-bonus') ? ov.querySelector('#b20i-bonus').value : (o.bonus || null);
      const dc = ov.querySelector('#b20i-dc') ? ov.querySelector('#b20i-dc').value : null;
      const crit = ov.querySelector('#b20i-crit') ? ov.querySelector('#b20i-crit').value : (o.crit || '20');
      const whisper = !!(ov.querySelector('#b20i-whisper') || {}).checked;
      const dmg = damages.map((d, i) => ({
        roll: (ov.querySelector('.b20i-dmg-roll[data-i="' + i + '"]') || {}).value || d.roll,
        type: (ov.querySelector('.b20i-dmg-type[data-i="' + i + '"]') || {}).value || d.type
      }));
      saveOverrides(key, {
        bonus: bonus,
        saveAttr: save ? save[1] : o.saveAttr,
        saveDc: dc || o.saveDc,
        dc: dc,
        damages: dmg,
        extraMod: o.extraMod || '',
        crit: crit,
        adv: o.adv || 'normal',
        whisper: whisper
      });
      ov.remove();
      const newDc = dc || (dcMatch ? dcMatch[1] : null);
      let patched = plain;
      if (newDc && /DC\s*\d+/i.test(patched)) {
        patched = patched.replace(/DC\s*\d+/i, 'DC ' + newDc);
      }
      if (atk && bonus !== null && bonus !== undefined) {
        const norm = String(bonus).replace(/^\+/, '');
        patched = patched.replace(/(Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?)\*?\s*[+-]?\d+/i, '$1' + (Number(norm) >= 0 ? '+' : '') + norm);
      }
      dmg.forEach((d, i) => {
        const oldRoll = damages[i] ? damages[i].roll : null;
        if (oldRoll && d.roll !== oldRoll) {
          patched = patched.split(oldRoll.replace(/\s+/g, '')).join(d.roll);
          patched = patched.split(oldRoll).join(d.roll);
        }
      });
      postDescriptionToRoll20(name, patched, whisper);
    });
  });
}

let popupsEnabled = true;

function loadPopupPref() {
  try {
    if (browser.storage.session) {
      browser.storage.session.get('b20i-popups').then((r) => {
        if (r['b20i-popups'] !== undefined) popupsEnabled = !!r['b20i-popups'];
      if (r['b20i-extra-hidden'] !== undefined) extraSpellsHidden = !!r['b20i-extra-hidden'];
      if (r['b20i-show-controls'] !== undefined) showControls = !!r['b20i-show-controls'];
      if (r['b20i-show-edits'] !== undefined) showEdits = !!r['b20i-show-edits'];
      if (r['b20i-show-ba'] !== undefined) showBonusActions = !!r['b20i-show-ba'];
      if (r['b20i-show-react'] !== undefined) showReactions = !!r['b20i-show-react'];
      if (r['b20i-show-la'] !== undefined) showLegendaryActions = !!r['b20i-show-la'];
      });
    }
  } catch (e) {}
}
loadPopupPref();

async function clearOverrides() {
  try {
    if (browser.storage.session) {
      const all = await browser.storage.session.get(null);
      const keys = Object.keys(all).filter((k) => k.indexOf('b20i-ovr|') === 0 || k.indexOf('b20i-desc-ovr|') === 0);
      if (keys.length) await browser.storage.session.remove(keys);
    }
  } catch (e) {}
  if (window.__b20iOvr) window.__b20iOvr = {};
}

function openInfoDialog() {
  const old = document.getElementById('b20i-info-dialog');
  if (old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'b20i-info-dialog';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#1e1e1e;color:#eee;padding:18px;border-radius:8px;min-width:340px;max-width:520px;max-height:80vh;overflow:auto;font:14px/1.5 sans-serif;border:2px solid #2b6cb0;';
  box.innerHTML = `
    <div style="font-weight:bold;font-size:16px;margin-bottom:10px;">B2R20MR — Info</div>
    <div style="margin-bottom:10px;"><span style="display:inline-block;width:14px;height:14px;border:2px solid #c0392b;border-radius:3px;vertical-align:middle;margin-right:6px;"></span><b>Red box</b> = attack roll or saving throw on the sheet. Click it to post the roll to Roll20 (attack rolls, damage dice and save DC included).</div>
    <div style="margin-bottom:10px;"><span style="display:inline-block;width:14px;height:14px;border:2px solid #2b6cb0;border-radius:3px;vertical-align:middle;margin-right:6px;"></span><b>Blue box</b> = ability card. Click it to post the full description of that ability to the Roll20 chat.</div>
    <div style="margin-bottom:10px;"><span style="display:inline-block;background:#c0392b;color:#fff;border-radius:3px;padding:0 5px;font-size:11px;vertical-align:middle;margin-right:6px;">⚡</span><b>Spell cast button</b>: hover a spell listed in the sheet — a ⚡ button appears next to it. Click to open the casting dialog (level, DC, attack bonus, damage bonus, description) and send it to Roll20.</div>
    <div style="margin-bottom:10px;"><b>Popup adjustments toggle</b>: switches the dialogue window on/off that lets you adjust creature bonuses (attack, DC, damage, advantage, whisper).</div>
    <div style="margin-bottom:10px;"><b>Extra spells toggle</b>: shows/hides the "Add spell" section (import button + imported spells list).</div>
    <div style="margin-bottom:10px;"><b>Add spell</b>: open any spell page on dndbeyond.com, click the blue <b>"Save info"</b> button there, then come back to the creature sheet and import the saved spell via this button to cast it with this monster.</div>
    <div style="text-align:right;margin-top:8px;"><button id="b20i-info-close" style="cursor:pointer;">Close</button></div>`;
  ov.appendChild(box);
  document.body.appendChild(ov);
  ov.querySelector('#b20i-info-close').addEventListener('click', () => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}

function injectToggle() {
  if (document.getElementById('b20i-popup-toggle')) return;
  const h1 = document.querySelector('h1');
  if (!h1 || !h1.parentNode) return;
  const wrap = document.createElement('div');
  wrap.id = 'b20i-popup-toggle';
  wrap.style.cssText = 'margin:0 0 6px 0;font:12px sans-serif;color:#333;display:flex;align-items:center;gap:6px;';
  wrap.innerHTML = 'Popup adjustments: <label style="position:relative;display:inline-block;width:34px;height:18px;">' +
    '<input type="checkbox" id="b20i-popup-cb" style="opacity:0;width:0;height:0;">' +
    '<span style="position:absolute;inset:0;background:#999;border-radius:18px;transition:.2s;"></span></label>';
  h1.parentNode.insertBefore(wrap, h1);
  if (!document.getElementById('b20i-info-btn')) {
    const info = document.createElement('button');
    info.id = 'b20i-info-btn';
    info.textContent = 'B2R20MR Info';
    info.style.cssText = 'margin-left:14px;cursor:pointer;background:#2b6cb0;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:12px;';
    info.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openInfoDialog(); });
    wrap.appendChild(info);
    if (location.pathname.indexOf('/monsters/') !== -1 && !document.getElementById('b20i-copy-sheet')) {
      const cp = document.createElement('button');
      cp.id = 'b20i-copy-sheet';
      cp.textContent = '📋 Copy edits & additions';
      cp.title = 'Copy all custom (green) entries and edits (purple) of this creature as JSON';
      cp.style.cssText = 'margin-left:8px;cursor:pointer;background:#2b6cb0;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:12px;';
      cp.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const data = {};
        const mon = currentMonster();
        const edits = await getEdits();
        const ekey = 'b20i-edits|' + mon;
        if (Object.keys(edits).length) data[ekey] = edits;
        for (const sec of CUSTOM_SECTIONS) {
          const list = await getCustomEntries(sec);
          if (list.length) data['b20i-custom|' + mon + '|' + sec] = list;
        }
        const cs = await getCreatureSpells();
        if (cs.length) data['b20i-cspells|' + mon] = cs;
        const payload = JSON.stringify({ app: 'b2r20mr', version: 1, monster: mon, data }, null, 2);
        try {
          await navigator.clipboard.writeText(payload);
          cp.textContent = '✓ copied';
          setTimeout(() => { cp.textContent = '📋 Copy edits & additions'; }, 1500);
        } catch (err) {
          prompt('Copy failed, copy manually:', payload);
        }
      });
      wrap.appendChild(cp);
    }
  }
  const cb = wrap.querySelector('#b20i-popup-cb');
  const knob = wrap.querySelector('span');
  const paint = () => {
    cb.checked = popupsEnabled;
    knob.style.background = popupsEnabled ? '#2b6cb0' : '#999';
    knob.style.setProperty('--x', popupsEnabled ? '16px' : '0px');
    knob.style.boxShadow = popupsEnabled ? '16px 0 0 0 #fff inset' : '0 0 0 0 #fff inset';
  };
  paint();
  cb.addEventListener('change', () => {
    popupsEnabled = cb.checked;
    paint();
    if (!popupsEnabled) clearOverrides();
    try {
      if (browser.storage.session) browser.storage.session.set({ 'b20i-popups': popupsEnabled });
    } catch (e) {}
  });
}

function injectButtons() {
  const stat = document.querySelector('.mon-stat-block') || document.querySelector('[class*="mon-stat-block"]') || document.body;
  stat.querySelectorAll('strong').forEach((strong) => {
    if (strong.dataset.b20iDone) return;
    const p = strong.closest('p') || strong.parentElement;
    if (!p) return;
    let name = strong.textContent.replace(/[.\s]+$/, '').trim();
    if (!name || name.length > 80 || !/[A-Za-z]/.test(name) || /^\d/.test(name)) {
      let el = p;
      let fallback = '';
      for (let i = 0; i < 6 && el && !fallback; i++) {
        const prev = el.previousElementSibling;
        if (prev) {
          const s2 = prev.querySelector('strong') || (prev.tagName === 'STRONG' ? prev : null);
          if (s2) {
            const t = (s2.textContent || '').replace(/[.\s]+$/, '').trim();
            if (t && t.length <= 80 && /[A-Za-z]/.test(t) && /\.$/.test((s2.textContent || '').trim())) fallback = t;
          }
        }
        el = el.parentElement;
        if (!fallback && el) {
          const s2 = el.querySelector('strong');
          if (s2 && s2 !== strong) {
            const t = (s2.textContent || '').replace(/[.\s]+$/, '').trim();
            if (t && t.length <= 80 && /\.$/.test((s2.textContent || '').trim())) fallback = t;
          }
        }
      }
      if (fallback) name = fallback;
    }
    const clone = p.cloneNode(true);
    clone.querySelectorAll(ROLL_BTN_SEL + ', .b20i-desc-wrap, .b20i-desc-btn, .b20i-atk-btn, .b20i-edit-btn, .b20i-sec-add, .b20i-spell-cast').forEach((n) => n.remove());
    const desc = clone.innerHTML.trim();
    if (!name || !desc || name.length > 80) return;
    if (!/[A-Za-z]/.test(name)) return;
    if (/^[\d+\-–()d\s]+$/i.test(name)) return;
    if (name.endsWith(':')) return;
    if (!/\.$/.test(strong.textContent.trim()) && !strong.classList.contains('b20i-custom-name')) return;
    if (!strong.classList.contains('b20i-custom-name')) {
      const raw = strong.textContent.trim();
      if (/\d+d\d+/i.test(raw) && /\bdamage\b/i.test(raw)) return;
      if (/^\d/.test(raw) && raw.length < 80) return;
      if (/^(DC|Hit|Attack|Save)\b/i.test(raw)) return;
    }
    const btn = p.querySelector(ROLL_BTN_SEL);
    const anchor = btn || strong;
    if (anchor.parentNode.querySelector(':scope > .b20i-desc-btn, :scope > div > .b20i-desc-btn')) return;
    strong.dataset.b20iDone = '1';
    addEditButton(anchor, name, () => {
      const cl = p.cloneNode(true);
      cl.querySelectorAll('.b20i-edit-btn, .b20i-sec-add, .b20i-atk-btn, .b20i-desc-btn, .b20i-desc-wrap, .b20i-spell-cast').forEach((n) => n.remove());
      return (cl.textContent || '').replace(new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.?\\s*'), '').trim();
    }, false, null, null, -1);
    let plain = p.textContent || '';
    let atk = plain.match(/([\w\s]+?)Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?\*?\s*([+-]?\d+)/i);
    let saveM = parseSaveInfo(plain);
    if (!atk && !saveM) {
      const container = p.parentElement;
      let text = plain;
      if (container) {
        const kids = Array.from(container.children);
        const startIdx = kids.indexOf(p);
        for (let i = startIdx; i < kids.length; i++) {
          const k = kids[i];
          const strongs = Array.from(k.querySelectorAll('strong')).filter((s) => s !== strong && /\.$/.test((s.textContent || '').trim()) && (s.textContent || '').trim().length < 80);
          if (i > startIdx && (k.tagName === 'STRONG' || strongs.length)) break;
          text += ' ' + (k.textContent || '');
          const a2 = text.match(/([\w\s]+?)Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?\*?\s*([+-]?\d+)/i);
          const s2 = parseSaveInfo(text);
          if (a2 || s2) { plain = text; atk = a2; saveM = s2; console.log('[B20I] detected in siblings for', name, a2 ? 'atk' : 'save'); break; }
        }
      }
      if (!atk && !saveM) console.log('[B20I] no atk/save found for', name);
    }
  const save = saveM ? [saveM.attr + ' Saving Throw: DC ' + saveM.dc, saveM.attr, saveM.dc] : null;
    if (atk || save) {
      if (anchor.parentNode && anchor.parentNode.querySelector(':scope > .b20i-atk-btn, :scope > div > .b20i-atk-btn')) return;
      const wrap0 = document.createElement('div');
      wrap0.className = 'b20i-desc-wrap';
      const atkBonus = atk ? atk[2] : null;
      const hitIdx0 = plain.search(/Hit:/i);
      const dmgText0 = (hitIdx0 >= 0 ? plain.slice(hitIdx0) : plain);
      const rb0 = document.createElement('button');
      rb0.className = 'b20i-atk-btn';
      rb0.textContent = '';
      rb0.title = atk ? 'Attack roll: ' + name + ' ' + atkBonus : 'Saving throw: ' + save[1] + ' DC ' + save[2];
      rb0.style.cssText = 'display:block;width:14px;height:14px;margin:0 0 2px 0;cursor:pointer;background:none;border:2px solid #c0392b;border-radius:3px;padding:0;';
      rb0.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const curPlain = dedupeSentences(((entryContainerOf(strong).textContent || strong.parentElement.textContent || '') || plain).replace(/✏️|🗑|📋|⚡|➕/g, '').replace(/\s{2,}/g, ' ').trim());
        console.log('[B20I] roll click', name, 'showEdits=', showEdits, 'text=', curPlain.slice(0, 120));
        const curAtk = curPlain.match(/([\w\s]+?)Attack(?:\s+Roll)?:\s*(?:to hit,?\s*)?\*?\s*([+-]?\d+)/i);
        const curSave = parseSaveInfo(curPlain);
        const curHit = curPlain.search(/Hit:/i);
        const curDmgText = curHit >= 0 ? curPlain.slice(curHit) : curPlain;
        const damages = parseDamageParts(curDmgText);
        console.log('[B20I] parsed damages', JSON.stringify(damages));
        const curBonus = curAtk ? curAtk[2] : atkBonus;
        const curName = (strong.textContent || name).replace(/[.\s]+$/, '').trim();
        const escName = curName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const descForMsg = (curAtk ? trailingDesc(curPlain) : curPlain).replace(new RegExp('^' + escName + '\\.?\\s*', 'i'), '').trim();
        if (!popupsEnabled) {
          loadOverrides(storeKey(name)).then((saved) => {
            postAttackToRoll20(curName, curBonus, curSave ? curSave.attr : (save ? save[1] : null), curSave ? curSave.dc : (save ? save[2] : null), damages, (saved && saved.extraMod) || '', (saved && saved.crit) || '20', (saved && saved.adv) || 'normal', !!(saved && saved.whisper), descForMsg);
          });
          return;
        }
        openRollDialog({
          title: curName,
          name: curName,
          bonus: curBonus,
          saveAttr: curSave ? curSave.attr : (save ? save[1] : null),
          saveDc: curSave ? curSave.dc : (save ? save[2] : null),
          damages: damages,
          desc: curPlain,
          descOut: descForMsg
        });
      });
      wrap0.appendChild(rb0);
      anchor.parentNode.insertBefore(wrap0, anchor);
      return;
    }
    if (!/\.$/.test(strong.textContent.trim()) && !strong.classList.contains('b20i-custom-name')) return;
    if (!strong.classList.contains('b20i-custom-name')) {
      const raw = strong.textContent.trim();
      if (/\d+d\d+/i.test(raw) && /\bdamage\b/i.test(raw)) return;
      if (/^\d/.test(raw) && raw.length < 80) return;
      if (/^(DC|Hit|Attack|Save)\b/i.test(raw)) return;
    }
    const b = document.createElement('button');
    b.className = 'b20i-desc-btn';
    b.textContent = '';
    b.title = 'Post "' + name + '" description to Roll20 chat';
    b.style.cssText = 'display:block;width:14px;height:14px;margin:0 0 2px 0;cursor:pointer;background:none;border:2px solid #2b6cb0;border-radius:3px;padding:0;';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const live = p.cloneNode(true);
      live.querySelectorAll('.b20i-edit-btn, .b20i-sec-add, .b20i-atk-btn, .b20i-desc-btn, .b20i-desc-wrap, .b20i-spell-cast').forEach((n) => n.remove());
      const curDesc = (live.textContent || '').trim();
      if (!popupsEnabled) {
        postDescriptionToRoll20(name, curDesc);
        return;
      }
      openDescDialog(name, curDesc);
    });
    const wrap = document.createElement('div');
    wrap.className = 'b20i-desc-wrap';
    wrap.appendChild(b);
    const host = anchor.parentNode || strong.parentNode;
    host.insertBefore(wrap, anchor);
  });
}

function parseSpellPopup(el) {
  const raw = el.innerText || stripHtml(el.innerHTML);
  if (!/Casting Time/i.test(raw) || !/Components/i.test(raw)) return null;
  const header = el.querySelector('h1, h2, h3, [class*="name"], [class*="title"]');
  let name = stripHtml(header ? header.innerHTML : '').trim();
  if (!name || name === 'Spell') {
    const firstLine = (raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0]) || '';
    if (firstLine && firstLine.length <= 60) name = firstLine;
  }
  if (!name) name = 'Spell';
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const LABELS = 'LEVEL|CASTING TIME|RANGE\\/AREA|RANGE|COMPONENTS|DURATION|SCHOOL OF MAGIC|SCHOOL|ATTACK\\/SAVE|DAMAGE\\/EFFECT';
  const nextLabel = new RegExp('^(' + LABELS + ')\\s*$', 'i');
  const field = (label) => {
    const sameLine = new RegExp('^' + label + '\\s*[:\\-]?\\s*(.+)$', 'i');
    const alone = new RegExp('^' + label + '\\s*$', 'i');
    for (let i = 0; i < lines.length; i++) {
      if (nextLabel.test(lines[i]) && !alone.test(lines[i])) {
        const sl = lines[i].match(sameLine);
        if (sl && sl[1].trim()) return sl[1].trim();
        continue;
      }
      if (alone.test(lines[i])) {
        const vals = [];
        for (let j = i + 1; j < lines.length; j++) {
          if (nextLabel.test(lines[j])) break;
          vals.push(lines[j]);
        }
        return vals.join(' ').trim();
      }
    }
    return '';
  };
  const level = field('Level');
  const castingTime = field('Casting Time');
  const range = field('Range/Area') || field('Range');
  const components = field('Components');
  const duration = field('Duration');
  const school = field('School of Magic') || field('School');
  const attackSave = field('Attack/Save') || field('Attack');
  const saveMatch = attackSave.match(/(\w+)\s*(?:Saving Throw|Save)/i);
  const saveAttr = saveMatch ? saveMatch[1] : '';
  const attackType = /none/i.test(attackSave) ? 'none' : (/attack|ranged|melee/i.test(attackSave) ? 'attack' : (saveAttr ? 'save' : 'none'));
  const dmgIdx = lines.findIndex((l) => /^DAMAGE\/EFFECT(\s|$)/i.test(l));
  let description = '';
  const descEl = el.querySelector('[class*="description"], [class*="body"], [class*="content"]');
  if (descEl) description = stripHtml(descEl.innerHTML);
  if (!description && dmgIdx >= 0) {
    const body = [];
    for (let j = dmgIdx + 1; j < lines.length; j++) body.push(lines[j]);
    description = body.join(' ').trim();
  }
  if (!description) {
    const infoIdx = lines.map((l, i) => i).filter((i) => new RegExp('^(' + LABELS + ')', 'i').test(lines[i]));
    if (infoIdx.length) description = lines.slice(infoIdx[infoIdx.length - 1] + 1).join(' ').trim();
  }
  const damages = parseDamageParts(description);
  let athigher = '';
  const hlMatch = description.match(/((?:At Higher Levels|Using a Higher-Level Spell Slot)\.?[\s\S]*)$/i);
  if (hlMatch) {
    athigher = hlMatch[1].trim();
    description = description.slice(0, hlMatch.index).trim();
  }
  return {
    name: name,
    level: level,
    school: school,
    castingTime: castingTime,
    range: range,
    components: components,
    duration: duration,
    saveAttr: attackType === 'save' ? saveAttr : '',
    attackType: attackType,
    damages: damages,
    description: description,
    athigherlevels: athigher,
    upcast: !!athigher
  };
}


function injectSpellButton(popup, spell) {
  if (popup.querySelector('.b20i-spell-cast')) return;
  const head = popup.querySelector('h1, h2, h3, [class*="header"], [class*="title"]') || popup.firstElementChild;
  if (!head) return;
  const b = document.createElement('button');
  b.className = 'b20i-spell-cast';
  b.textContent = '⚡';
  b.title = 'Cast "' + spell.name + '" via B2R20MR (Roll20)';
  b.style.cssText = 'margin-left:8px;cursor:pointer;background:#c0392b;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:12px;vertical-align:middle;';
  b.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    openSpellDialog(spell);
  });
  head.appendChild(b);
}

function parseHigherLevelDamage(text) {
  const t = String(text || '');
  const dice = (t.match(/(\d+d\d+)/i) || [])[1];
  if (!dice) return null;
  if (!/increase|higher|above/i.test(t)) return null;
  const numWord = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const stepM = t.match(/(?:for )?(?:every|each)\s*(?:(\d+)|one|two|three|four|five|six)[\s-]*(?:spell[\s-]*)?slot[\s-]*levels?/i)
    || t.match(/(?:every|each)\s*(?:(\d+)|one|two|three|four|five|six)\s*levels?/i);
  const step = stepM ? Number(stepM[1] || numWord[(stepM[1] || stepM[0].replace(/^\D+/, '').toLowerCase())] || 1) : 1;
  const thrM = t.match(/above\s*(\d+)(?:st|nd|rd|th)?/i);
  const threshold = thrM ? Number(thrM[1]) : null;
  const fixed = [];
  const reFixed = /(?:(\d+)(?:st|nd|rd|th)[- ]level|at (\d+)(?:st|nd|rd|th) level)[^.]*?(?:damage (?:is|increases(?: to)?))\s*(\d+d\d+)/gi;
  let fm;
  while ((fm = reFixed.exec(t))) {
    fixed.push({ level: Number(fm[1] || fm[2]), dice: fm[3] });
  }
  return { dice: dice, step: step || 1, threshold: threshold, fixed: fixed };
}

function openSpellDialog(spell) {
  const key = storeKey('spell:' + spell.name);
  loadOverrides(key).then((saved) => {
    const s = saved || {};
    const old = document.getElementById('b20i-spell-dialog');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'b20i-spell-dialog';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:360px;max-width:480px;font:14px sans-serif;border:2px solid #2b6cb0;';
    const meta = [spell.level, spell.school, spell.castingTime, spell.range, spell.duration].filter(Boolean).join(' · ');
    let html = '<div style="font-weight:bold;font-size:16px;margin-bottom:4px;">' + spell.name + '</div>';
    if (meta) html += '<div style="color:#aaa;margin-bottom:10px;font-size:12px;">' + meta + '</div>';
    const baseLevel = parseInt(spell.level) || 0;
    if (spell.level && !/cantrip/i.test(spell.level)) {
      const cur = s.level !== undefined ? Number(s.level) : baseLevel;
      html += '<div style="margin-bottom:8px;">Cast at level: <select id="b20i-spl-level">';
      for (let l = 0; l <= 9; l++) {
        const label = l === 0 ? 'Cantrip' : l + (l === 1 ? 'st' : l === 2 ? 'nd' : l === 3 ? 'rd' : 'th');
        html += '<option value="' + l + '"' + (l === cur ? ' selected' : '') + '>' + label + '</option>';
      }
      html += '</select></div>';
    }
    html += '<div style="margin-bottom:8px;">Spell attack modifier: <input id="b20i-spl-atkmod" type="number" value="' + (s.atkMod !== undefined ? s.atkMod : (spell.attackType === 'attack' || /attack/i.test(spell.description || '') ? getSpellAttackMod() : '')) + '" placeholder="e.g. 8" style="width:60px;background:#000;color:#eee;border:1px solid #666;"> Attack roll bonus: <input id="b20i-spl-atkbonus" value="' + (s.atkBonus || '') + '" placeholder="e.g. 1d4 or +2" style="width:80px;background:#000;color:#eee;border:1px solid #666;"></div>';
    loadOverrides(storeKey('spellDc')).then((cs) => { window.__b20iCreatureDc = (cs && cs.saveDc) || ''; });
    const dcDefault = s.saveDc || (window.__b20iCreatureDc || '') || getSpellSaveDC();
    html += '<div style="margin-bottom:8px;">Save: ' + (spell.saveAttr || '') + ' DC <input id="b20i-spl-dc" type="number" value="' + dcDefault + '" placeholder="e.g. 17" style="width:60px;background:#000;color:#eee;border:1px solid #666;"> Damage bonus: <input id="b20i-spl-dmgbonus" value="' + (s.dmgBonus || '') + '" placeholder="e.g. 1d6" style="width:80px;background:#000;color:#eee;border:1px solid #666;"></div>';
    const dmgs = (s.damages && s.damages.length ? s.damages : spell.damages);
    if (dmgs.length) {
      html += '<div style="margin-bottom:8px;">Damage:</div>';
      dmgs.forEach((d, i) => {
        html += '<div style="margin-bottom:4px;"><input class="b20i-spl-dmg-roll" data-i="' + i + '" value="' + d.roll + '" style="width:90px;background:#000;color:#eee;border:1px solid #666;"> <input class="b20i-spl-dmg-type" data-i="' + i + '" value="' + d.type + '" style="width:110px;background:#000;color:#eee;border:1px solid #666;"></div>';
      });
    }
    if (spell.attackType === 'attack' || spell.attackType === 'save' || spell.saveAttr) {
      html += '<div style="margin-bottom:8px;"><label><input type="checkbox" id="b20i-spl-desc"' + (s.noDesc ? '' : ' checked') + '> Include description</label></div>';
    }
    html += '<div style="margin-bottom:8px;">Roll: <select id="b20i-spl-adv"><option value="normal"' + (s.adv === 'normal' || !s.adv ? ' selected' : '') + '>Normal</option><option value="adv"' + (s.adv === 'adv' ? ' selected' : '') + '>Advantage</option><option value="dis"' + (s.adv === 'dis' ? ' selected' : '') + '>Disadvantage</option></select> <label><input type="checkbox" id="b20i-spl-whisper"' + (s.whisper ? ' checked' : '') + '> Whisper to GM</label></div>';
    html += '<div style="margin-top:12px;text-align:right;"><button id="b20i-spl-cancel" style="margin-right:8px;">Cancel</button><button id="b20i-spl-send" style="background:#2b6cb0;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;">Send to Roll20</button></div>';
    box.innerHTML = html;
    ov.appendChild(box);
    document.body.appendChild(ov);
    ov.querySelector('#b20i-spl-cancel').addEventListener('click', () => ov.remove());
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    ov.querySelector('#b20i-spl-send').addEventListener('click', () => {
      const levelEl = ov.querySelector('#b20i-spl-level');
      const atkMod = (ov.querySelector('#b20i-spl-atkmod') || {}).value || null;
      const atkBonus = (ov.querySelector('#b20i-spl-atkbonus') || {}).value || '';
      const dc = spell.saveAttr ? ((ov.querySelector('#b20i-spl-dc') || {}).value || null) : null;
      const dmgBonus = (ov.querySelector('#b20i-spl-dmgbonus') || {}).value || '';
      const adv = (ov.querySelector('#b20i-spl-adv') || {}).value || 'normal';
      const whisper = !!(ov.querySelector('#b20i-spl-whisper') || {}).checked;
      const damages = spell.damages.length ? dmgs.map((d, i) => ({
        roll: (ov.querySelector('.b20i-spl-dmg-roll[data-i="' + i + '"]') || {}).value || d.roll,
        type: (ov.querySelector('.b20i-spl-dmg-type[data-i="' + i + '"]') || {}).value || d.type
      })) : [];
      if (dmgBonus) {
        const b = dmgBonus.trim();
        damages.forEach((d) => { d.roll = d.roll + (b.charAt(0) === '-' ? b : '+' + b); });
      }
      const castLevel = levelEl ? Number(levelEl.value) : baseLevel;
      const baseLvl = parseInt(spell.level) || 0;
      const hl = parseHigherLevelDamage(spell.athigherlevels || '');
      if (hl && damages.length) {
        const fixedHit = (hl.fixed || []).filter((f) => f.level <= castLevel).sort((a, b) => b.level - a.level)[0];
        if (fixedHit) {
          const idx = damages[0].roll.search(/\d+d\d+/i);
          if (idx >= 0) damages[0].roll = fixedHit.dice + damages[0].roll.slice(idx + damages[0].roll.match(/\d+d\d+/i)[0].length);
        } else {
          const thr = hl.threshold !== null ? hl.threshold : baseLvl;
          const steps = castLevel > thr ? Math.floor((castLevel - thr) / hl.step) : 0;
          if (steps > 0) {
            const parts = String(hl.dice).split(/d/i);
            const cnt = (Number(parts[0]) || 1) * steps;
            const extraDice = cnt + 'd' + (parts[1] || '6');
            damages.forEach((d) => { d.roll = d.roll + '+' + extraDice; });
          }
        }
      }
      const descCb0 = ov.querySelector('#b20i-spl-desc');
      const includeDesc0 = descCb0 ? descCb0.checked : true;
      saveOverrides(key, { level: levelEl ? levelEl.value : undefined, atkMod: atkMod, atkBonus: atkBonus, saveDc: dc, dmgBonus: dmgBonus, damages: damages, adv: adv, whisper: whisper, noDesc: !includeDesc0 });
      if (dc) saveOverrides(storeKey('spellDc'), { saveDc: dc });
      ov.remove();
      const at = spell.attackType || (spell.saveAttr ? 'save' : (/ranged spell attack|melee spell attack|weapon attack|spell attack/i.test(spell.description || '') ? 'attack' : 'none'));
      const isAtk = at === 'attack';
      const isSave = at === 'save' || !!spell.saveAttr;
      const totalAtk = isAtk && atkMod !== null && atkMod !== '' ? (Number(atkMod) + (parseInt(atkBonus) || 0)) : null;
      const bonusStr = isAtk ? (totalAtk !== null ? (totalAtk >= 0 ? '+' + totalAtk : String(totalAtk)) : '+0') : null;
      const fullDesc = includeDesc0 ? (spell.description + (spell.athigherlevels ? ' ' + spell.athigherlevels : '')) : '';
      postAttackToRoll20(spell.name, bonusStr, isSave ? (spell.saveAttr || null) : null, isSave ? dc : null, damages, isAtk && atkBonus ? atkBonus : '', '20', adv, whisper, fullDesc,
        { level: levelEl ? levelEl.options[levelEl.selectedIndex].text : spell.level, school: spell.school, castingTime: spell.castingTime, range: spell.range, components: spell.components, duration: spell.duration, athigherlevels: spell.athigherlevels || '', attackType: at });
    });
  });
}

function parseSpellPage() {
  const h1 = document.querySelector('h1');
  const name = h1 ? h1.textContent.trim() : 'Spell';
  const raw = document.body.innerText || '';
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const LABELS = 'LEVEL|CASTING TIME|RANGE\\/AREA|RANGE|COMPONENTS|DURATION|SCHOOL OF MAGIC|SCHOOL|ATTACK\\/SAVE|DAMAGE\\/EFFECT';
  const nextLabel = new RegExp('^(' + LABELS + ')\\s*$', 'i');
  const field = (label) => {
    const alone = new RegExp('^' + label + '\\s*$', 'i');
    const sameLine = new RegExp('^' + label + '\\s*[:\\-]?\\s*(.+)$', 'i');
    for (let i = 0; i < lines.length; i++) {
      if (nextLabel.test(lines[i]) && !alone.test(lines[i])) {
        const sl = lines[i].match(sameLine);
        if (sl && sl[1].trim()) return sl[1].trim();
        continue;
      }
      if (alone.test(lines[i])) {
        const vals = [];
        for (let j = i + 1; j < lines.length; j++) {
          if (nextLabel.test(lines[j])) break;
          vals.push(lines[j]);
        }
        return vals.join(' ').trim();
      }
    }
    return '';
  };
  let description = field('DAMAGE/EFFECT');
  if (!description) {
    const m = raw.match(/DAMAGE\/EFFECT\s*[:\-]?\s*([\s\S]{40,})/i);
    if (m) description = m[1].split(/\n{2,}/)[0].trim();
  }
  description = description.split(/\*?\s*-\s*\(|Spell Tags:|Available For:|Player.s Handbook, pg\.|Comments/i)[0].trim();
  if (!description) {
    const art = document.querySelector('article, [class*="spell-detail"], [class*="description"]');
    if (art) description = stripHtml(art.innerHTML);
  }
  if (!field('Level')) {
    const lm = raw.match(/^\s*(Cantrip|\d+(?:st|nd|rd|th)\s*(?:-level)?)/im);
    if (lm) lines.splice(0, 0, 'LEVEL', lm[1]);
  }
  let athigher = '';
  const hl = description.match(/((?:At Higher Levels|Using a Higher-Level Spell Slot)\.?[\s\S]*)$/i);
  if (hl) { athigher = hl[1].trim(); description = description.slice(0, hl.index).trim(); }
  const attackSave = field('Attack/Save') || field('Attack');
  const saveMatch = attackSave.match(/(\w+)\s*(?:Saving Throw|Save)/i);
  let attackType = /none/i.test(attackSave) ? 'none' : (/attack|ranged|melee/i.test(attackSave) ? 'attack' : (saveMatch ? 'save' : ''));
  if (!attackType) {
    const d0 = description || '';
    if (/ranged spell attack|melee spell attack|weapon attack|spell attack/i.test(d0)) attackType = 'attack';
    else if (/\b(?:STR|DEX|CON|INT|WIS|CHA)\s*saving throw/i.test(d0)) attackType = 'save';
    else attackType = 'none';
  }
  return {
    name: name,
    level: field('Level') || (lines[1] && lines[0] === 'LEVEL' ? lines[1] : ''),
    school: field('School of Magic') || field('School'),
    castingTime: field('Casting Time'),
    range: field('Range/Area') || field('Range'),
    components: field('Components'),
    duration: field('Duration'),
    saveAttr: attackType === 'save' ? (saveMatch ? saveMatch[1] : '') : '',
    attackType: attackType,
    damages: parseDamageParts(description),
    description: description,
    athigherlevels: athigher,
    upcast: !!athigher
  };
}

async function getSavedSpells() {
  let list = [];
  try {
    const r = await browser.storage.sync.get({ b20iSavedSpells: [] });
    list = r.b20iSavedSpells || [];
  } catch (e) { console.error('[B20I] sync read failed', e); }
  if (!list.length) {
    try {
      const r2 = await browser.storage.local.get({ b20iSavedSpells: [] });
      list = r2.b20iSavedSpells || [];
    } catch (e) {}
  }
  if (!list.length) list = window.__b20iSaved || [];
  console.log('[B20I] saved spells loaded:', list.map((s) => s.name).join(', ') || '(none)');
  return list;
}

async function saveSpellToLibrary(spell) {
  const list = await getSavedSpells();
  const i = list.findIndex((s) => norm(s.name) === norm(spell.name));
  if (i >= 0) list[i] = spell; else list.push(spell);
  window.__b20iSaved = list;
  try { await browser.storage.sync.set({ b20iSavedSpells: list }); } catch (e) { console.error('[B20I] sync write failed', e); }
  try { await browser.storage.local.set({ b20iSavedSpells: list }); } catch (e) { console.error('[B20I] local write failed', e); }
  console.log('[B20I] library now:', list.map((s) => s.name).join(', '));
}

function injectSpellPageButton() {
  if (!/^\/spells\//.test(location.pathname)) return;
  if (document.querySelector('.b20i-save-spell')) return;
  const h1 = document.querySelector('h1');
  if (!h1) return;
  const b = document.createElement('button');
  b.className = 'b20i-save-spell';
  b.textContent = 'Save info';
  b.title = 'Save spell info for NPC import';
  b.style.cssText = 'margin-left:8px;cursor:pointer;background:#2b6cb0;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:12px;vertical-align:middle;';
  b.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    try {
      const spell = parseSpellPage();
      console.log('[B20I] parsed spell page:', JSON.stringify(spell).slice(0, 300));
      if (!spell.name || spell.name === 'Spell' || !spell.description) { alert('Could not parse spell info from this page.'); return; }
      await saveSpellToLibrary(spell);
      console.log('[B20I] spell saved:', spell.name);
      b.textContent = '✓ saved';
      setTimeout(() => { b.textContent = 'Save info'; }, 1500);
    } catch (e) {
      console.error('[B20I] save spell failed', e);
      alert('Save failed: ' + e.message);
    }
  });
  h1.parentNode.insertBefore(b, h1.nextSibling);
}

async function getCreatureSpells() {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  const key = 'b20i-cspells|' + monster.trim();
  let list = [];
  try {
    const r = await browser.storage.sync.get({ [key]: [] });
    list = r[key] || [];
  } catch (e) { console.error('[B20I] cspells sync read failed', e); }
  if (!list.length) {
    try {
      const r2 = await browser.storage.local.get({ [key]: [] });
      list = r2[key] || [];
    } catch (e) {}
  }
  if (!list.length) list = window.__b20iCSpells || [];
  console.log('[B20I] creature spells for', monster.trim(), ':', list.map((s) => s.name).join(', ') || '(none)');
  return list;
}

async function setCreatureSpells(list) {
  const monster = (document.querySelector('h1') || {}).textContent || '';
  const key = 'b20i-cspells|' + monster.trim();
  window.__b20iCSpells = list;
  try { await browser.storage.sync.set({ [key]: list }); } catch (e) { console.error('[B20I] cspells sync write failed', e); }
  try { await browser.storage.local.set({ [key]: list }); } catch (e) { console.error('[B20I] cspells local write failed', e); }
  console.log('[B20I] creature spells saved:', list.map((s) => s.name).join(', '));
  renderImportedSpells();
}

function renderImportedSpells() {
  const panel = document.getElementById('b20i-imported-list');
  if (!panel) return;
  getCreatureSpells().then((list) => {
    panel.innerHTML = '';
    list.forEach((s) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:2px 0;';
      const label = document.createElement('span');
      label.textContent = s.name + (s.level ? ' (' + s.level + ')' : '');
      label.style.cssText = 'font-size:12px;color:#eee;';
      const cast = document.createElement('button');
      cast.textContent = '⚡';
      cast.title = 'Cast ' + s.name;
      cast.style.cssText = 'cursor:pointer;background:#c0392b;color:#fff;border:none;border-radius:3px;padding:0 6px;font-size:11px;';
      cast.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); openSpellDialog(s); });
      const del = document.createElement('button');
      del.textContent = '🗑';
      del.title = 'Remove ' + s.name + ' from this creature';
      del.style.cssText = 'cursor:pointer;background:#7a1f1f;color:#fff;border:none;border-radius:3px;padding:0 6px;font-size:11px;margin-left:4px;';
      del.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const cur = await getCreatureSpells();
        await setCreatureSpells(cur.filter((x) => norm(x.name) !== norm(s.name)));
      });
      row.appendChild(label);
      row.appendChild(cast);
      row.appendChild(del);
      panel.appendChild(row);
    });
  });
}

function openSpellPicker() {
  Promise.all([getSavedSpells(), getCreatureSpells()]).then(([lib, imported]) => {
    const old = document.getElementById('b20i-spell-picker');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'b20i-spell-picker';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:320px;max-width:440px;max-height:70vh;overflow:auto;font:14px sans-serif;border:2px solid #2b6cb0;';
    let html = '<div style="font-weight:bold;margin-bottom:10px;">Import spell for this creature</div>';
    if (!lib.length) html += '<div style="color:#999;margin-bottom:8px;">No saved spells yet. Open a spell on dndbeyond.com/spells/… and click "Save info".</div>';
    lib.forEach((s, i) => {
      const already = imported.some((x) => norm(x.name) === norm(s.name));
      html += '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;border-bottom:1px solid #333;padding-bottom:4px;"><span>' + s.name + (s.level ? ' <span style="color:#888;font-size:12px;">' + s.level + '</span>' : '') + '</span><span><button class="b20i-pick" data-i="' + i + '"' + (already ? ' disabled style="opacity:.4;"' : ' style="background:#2b6cb0;color:#fff;border:none;border-radius:4px;padding:2px 8px;cursor:pointer;"') + '>' + (already ? '✓ imported' : 'Import') + '</button></span></div>';
    });
    html += '<div style="margin-top:10px;display:flex;justify-content:space-between;"><button id="b20i-pick-clear" style="background:#7a1f1f;color:#fff;border:none;border-radius:4px;padding:3px 8px;cursor:pointer;">Clear imported spells</button><button id="b20i-pick-close">Close</button></div>';
    box.innerHTML = html;
    ov.appendChild(box);
    document.body.appendChild(ov);
    ov.querySelector('#b20i-pick-close').addEventListener('click', () => ov.remove());
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    ov.querySelector('#b20i-pick-clear').addEventListener('click', async () => {
      if (!confirm('Clear all imported spells for this creature?')) return;
      await setCreatureSpells([]);
      ov.remove();
    });
    ov.querySelectorAll('.b20i-pick').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const s = lib[Number(btn.dataset.i)];
        const cur = await getCreatureSpells();
        if (!cur.some((x) => norm(x.name) === norm(s.name))) {
          cur.push(s);
          await setCreatureSpells(cur);
        }
        btn.textContent = '✓ imported';
        btn.disabled = true;
        btn.style.opacity = '.4';
      });
    });
  });
}

let extraSpellsHidden = false;
let showControls = true;
let showEdits = true;

function injectCreatureSpellMenu() {
  try {
  if (location.pathname.indexOf('/monsters/') === -1) return;
  if (document.getElementById('b20i-extra-spells')) return;
  const toggles = document.getElementById('b20i-popup-toggle');
  const wrap = document.createElement('div');
  wrap.id = 'b20i-extra-spells';
  wrap.style.cssText = 'display:block;margin:0 0 6px 0;font:12px sans-serif;text-align:left;';
  if (toggles && toggles.parentNode) {
    toggles.parentNode.insertBefore(wrap, toggles.nextSibling);
  } else {
    const h1 = document.querySelector('h1');
    if (h1 && h1.parentNode) h1.parentNode.insertBefore(wrap, h1);
    else (document.body || document.documentElement).appendChild(wrap);
  }
  const b = document.createElement('button');
  b.className = 'b20i-add-spell';
  b.textContent = 'Add spell';
  b.title = 'Import a saved spell for this creature';
  b.style.cssText = 'cursor:pointer;background:#2b6cb0;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:12px;';
  b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); openSpellPicker(); });
  const list = document.createElement('div');
  list.id = 'b20i-imported-list';
  list.style.cssText = 'margin-top:4px;background:rgba(20,20,20,.9);border:1px solid #444;border-radius:4px;padding:4px 6px;min-width:140px;';
  wrap.appendChild(b);
  wrap.appendChild(list);
  renderImportedSpells();
  applyExtraSpellsVisibility();
  console.log('[B20I] extra-spells panel injected below toggles:', !!toggles);
  } catch (e) { console.error('[B20I] creature spell menu failed', e); }
}

function applyExtraSpellsVisibility() {
  const el = document.getElementById('b20i-extra-spells');
  if (el) el.style.display = extraSpellsHidden ? 'none' : 'block';
  const tg = document.getElementById('b20i-extra-toggle');
  if (tg) {
    const knob = tg.querySelector('.b20i-knob');
    if (knob) {
      knob.style.background = extraSpellsHidden ? '#999' : '#2b6cb0';
      knob.style.setProperty('--x', extraSpellsHidden ? '0px' : '16px');
      knob.style.boxShadow = extraSpellsHidden ? '0 0 0 0 #fff inset' : '16px 0 0 0 #fff inset';
    }
    const cb = tg.querySelector('input');
    if (cb) cb.checked = !extraSpellsHidden;
  }
}

function injectExtraToggle() {
  try {
    if (document.getElementById('b20i-extra-toggle')) return;
    const anchor = document.getElementById('b20i-popup-toggle');
    if (!anchor) return;
    const wrap = document.createElement('span');
    wrap.id = 'b20i-extra-toggle';
    wrap.title = 'Show extra spells (import button + imported list)';
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:14px;';
    wrap.innerHTML = 'Extra spells: <label style="position:relative;display:inline-block;width:34px;height:18px;">' +
      '<input type="checkbox" style="opacity:0;width:0;height:0;">' +
      '<span class="b20i-knob" style="position:absolute;inset:0;background:#2b6cb0;border-radius:18px;box-shadow:16px 0 0 0 #fff inset;transition:.2s;"></span></label>';
    anchor.appendChild(wrap);
    const cb = wrap.querySelector('input');
    const knob = wrap.querySelector('.b20i-knob');
    cb.checked = !extraSpellsHidden;
    wrap.querySelector('label').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      extraSpellsHidden = !extraSpellsHidden;
      cb.checked = !extraSpellsHidden;
      try { if (browser.storage.session) browser.storage.session.set({ 'b20i-extra-hidden': extraSpellsHidden }); } catch (err) {}
      applyExtraSpellsVisibility();
    });
    applyExtraSpellsVisibility();
  } catch (e) { console.error('[B20I] extra toggle failed', e); }
}


const CUSTOM_SECTIONS = ['TRAITS', 'ACTIONS', 'BONUS ACTIONS', 'REACTIONS', 'LEGENDARY ACTIONS'];

function currentMonster() {
  const h1 = document.querySelector('h1');
  return h1 ? h1.textContent.trim() : 'unknown';
}

async function getCustomEntries(section) {
  const key = 'b20i-custom|' + currentMonster() + '|' + section;
  let list = [];
  try { const r = await browser.storage.sync.get({ [key]: [] }); list = r[key] || []; } catch (e) {}
  if (!list.length) { try { const r2 = await browser.storage.local.get({ [key]: [] }); list = r2[key] || []; } catch (e) {} }
  if (!list.length) list = (window.__b20iCustom || {})[currentMonster() + '|' + section] || [];
  return list;
}

async function setCustomEntries(section, list) {
  const key = 'b20i-custom|' + currentMonster() + '|' + section;
  window.__b20iCustom = window.__b20iCustom || {};
  window.__b20iCustom[currentMonster() + '|' + section] = list;
  try { await browser.storage.sync.set({ [key]: list }); } catch (e) {}
  try { await browser.storage.local.set({ [key]: list }); } catch (e) {}
}

function findSectionHeader(sectionName, allowMarked) {
  const want = sectionName.toUpperCase();
  const cands = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,div,span,p,section,[class*="heading"],[class*="section"],[class*="title"]'));
  return cands.find((el) => headerTextOf(el) === want && (allowMarked || !el.querySelector('.b20i-sec-add')));
}

function openCustomEntryDialog(sectionName, headerEl) {
  const old = document.getElementById('b20i-custom-dialog');
  if (old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'b20i-custom-dialog';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:360px;max-width:520px;font:14px sans-serif;border:2px solid #1b5e20;';
  box.innerHTML = '<div style="font-weight:bold;margin-bottom:10px;">Add entry to ' + sectionName + '</div>' +
    '<div style="margin-bottom:8px;"><b>Name:</b> <input id="b20i-ce-name" style="width:100%;background:#000;color:#eee;border:1px solid #666;padding:3px;" placeholder="e.g. Tail Swipe."></div>' +
    '<div style="margin-bottom:8px;"><b>Description:</b><textarea id="b20i-ce-body" rows="6" style="width:100%;background:#000;color:#eee;border:1px solid #666;padding:3px;" placeholder="Attack roll, DC save, damage dice are detected automatically."></textarea></div>' +
    '<div id="b20i-ce-existing" style="margin-bottom:10px;"></div>' + '<div style="text-align:right;"><button id="b20i-ce-cancel" style="margin-right:8px;">Cancel</button><button id="b20i-ce-save" style="background:#1b5e20;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;">Save</button></div>';
  ov.appendChild(box);
  document.body.appendChild(ov);
  ov.querySelector('#b20i-ce-cancel').addEventListener('click', () => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  getCustomEntries(sectionName).then((list) => {
    const ex = ov.querySelector('#b20i-ce-existing');
    if (!list.length) return;
    ex.innerHTML = '<div style="font-weight:bold;margin-bottom:4px;">Existing entries:</div>';
    list.forEach((e, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;color:#3d9e4f;';
      const lbl = document.createElement('span');
      lbl.textContent = e.name;
      const del = document.createElement('button');
      del.textContent = 'Delete';
      del.style.cssText = 'cursor:pointer;background:#7a1f1f;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:11px;';
      del.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const cur = await getCustomEntries(sectionName);
        await setCustomEntries(sectionName, cur.filter((_, j) => j !== i));
        renderCustomEntries(sectionName, headerEl);
        ov.remove();
        openCustomEntryDialog(sectionName, headerEl);
      });
      row.appendChild(lbl);
      row.appendChild(del);
      ex.appendChild(row);
    });
  });
  ov.querySelector('#b20i-ce-save').addEventListener('click', async () => {
    const name = (ov.querySelector('#b20i-ce-name').value || '').trim();
    const body = (ov.querySelector('#b20i-ce-body').value || '').trim();
    if (!name || !body) { alert('Name and description required.'); return; }
    const list = await getCustomEntries(sectionName);
    list.push({ name: name, body: body });
    await setCustomEntries(sectionName, list);
    ov.remove();
    renderCustomEntries(sectionName, headerEl);
    setTimeout(() => injectButtons(), 50);
  });
}

const __b20iRenderedCustom = {};
function renderCustomEntries(sectionName, headerEl) {
  getCustomEntries(sectionName).then((list) => {
    if (!headerEl) headerEl = findSectionHeader(sectionName, true) || (document.querySelector('.b20i-created-section[data-section="' + sectionName + '"] h1, .b20i-created-section[data-section="' + sectionName + '"] h2, .b20i-created-section[data-section="' + sectionName + '"] h3, .b20i-created-section[data-section="' + sectionName + '"] h4'));
    if (!headerEl) return;
    const sig = JSON.stringify(list);
    if (__b20iRenderedCustom[sectionName] === sig && document.querySelector('.b20i-custom-entry[data-section="' + sectionName + '"]')) return;
    __b20iRenderedCustom[sectionName] = sig;
    document.querySelectorAll('.b20i-custom-entry[data-section="' + sectionName + '"]').forEach((n) => n.remove());
    let section = headerEl.parentElement;
    const created = document.querySelector('.b20i-created-section[data-section="' + sectionName + '"]');
    if (created && created.contains(headerEl)) section = created;
    if (!section) return;
    list.forEach((entry, idx) => {
      const div = document.createElement('div');
      div.className = 'b20i-custom-entry';
      div.dataset.section = sectionName;
      div.dataset.idx = String(idx);
      div.style.cssText = 'color:#3d9e4f;';
      const strong = document.createElement('strong');
      strong.className = 'b20i-custom-name';
      strong.textContent = entry.name.endsWith('.') ? entry.name : entry.name + '.';
      strong.style.color = '#3d9e4f';
      const p = document.createElement('p');
      p.textContent = ' ' + entry.body;
      p.style.color = '#3d9e4f';
      div.appendChild(strong);
      div.appendChild(p);
      addEditButton(strong, entry.name, () => entry.body, true, sectionName, headerEl, idx);
      section.appendChild(div);
    });
    injectButtons();
  });
}

function injectSectionAddButtons() {
  if (location.pathname.indexOf('/monsters/') === -1) return;
  CUSTOM_SECTIONS.forEach((sec) => {
    const header = findSectionHeader(sec);
    if (!header) return;
    if (header.querySelector('.b20i-sec-add')) return;
    const plus = document.createElement('button');
    plus.className = 'b20i-sec-add';
    plus.textContent = '+';
    plus.title = 'Add custom entry to ' + sec;
    plus.style.cssText = 'cursor:pointer;background:#2e7d32;color:#fff;border:none;border-radius:50%;width:16px;height:16px;line-height:14px;font-size:12px;padding:0;margin-left:6px;vertical-align:middle;';
    plus.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openCustomEntryDialog(sec, header);
    });
    header.appendChild(plus);
    renderCustomEntries(sec, header);
  });
}


const EDIT_COLOR = '#5e35b1';

async function getEdits() {
  const key = 'b20i-edits|' + currentMonster();
  let map = {};
  try { const r = await browser.storage.sync.get({ [key]: {} }); map = r[key] || {}; } catch (e) {}
  if (!Object.keys(map).length) { try { const r2 = await browser.storage.local.get({ [key]: {} }); map = r2[key] || {}; } catch (e) {} }
  if (!Object.keys(map).length) map = (window.__b20iEdits || {})[currentMonster()] || {};
  return map;
}

async function saveEdit(origName, name, body) {
  const key = 'b20i-edits|' + currentMonster();
  const map = await getEdits();
  origName = entryIdOf(origName);
  if (!map[origName]) {
    const strong = Array.from(document.querySelectorAll('strong')).find((s) => !s.classList.contains('b20i-custom-name') && (s.textContent || '').replace(/[.\s]+$/, '').trim().toLowerCase() === origName.toLowerCase());
    let origBody = '';
    if (strong) {
      const c = strong.parentElement;
      const containerText = c ? (c.textContent || '') : '';
      origBody = containerText.replace(new RegExp('^' + origName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.?\\s*'), '').replace(/✏️|🗑|📋|⚡|➕/g, '').replace(/\s{2,}/g, ' ').trim();
    }
    map[origName] = { name: name, body: body, origName: origName, origBody: origBody };
  } else {
    map[origName].name = name;
    map[origName].body = body;
  }
  window.__b20iEdits = window.__b20iEdits || {};
  window.__b20iEdits[currentMonster()] = map;
  try { await browser.storage.sync.set({ [key]: map }); } catch (e) {}
  try { await browser.storage.local.set({ [key]: map }); } catch (e) {}
}

function openEditDialog(origName, curName, curBody, isCustom, sectionName, headerEl, idx) {
  const old = document.getElementById('b20i-edit-dialog');
  if (old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'b20i-edit-dialog';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:999999;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#1e1e1e;color:#eee;padding:16px;border-radius:8px;min-width:360px;max-width:520px;font:14px sans-serif;border:2px solid #1b5e20;';
  box.innerHTML = '<div style="font-weight:bold;margin-bottom:10px;">Edit ' + curName + '</div>' +
    '<div style="margin-bottom:8px;"><b>Name:</b> <input id="b20i-ed-name" value="' + String(curName).replace(/"/g, '&quot;') + '" style="width:100%;background:#000;color:#eee;border:1px solid #666;padding:3px;"></div>' +
    '<div style="margin-bottom:8px;"><b>Description:</b><textarea id="b20i-ed-body" rows="6" style="width:100%;background:#000;color:#eee;border:1px solid #666;padding:3px;">' + String(curBody).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</textarea></div>' +
    '<div style="text-align:right;"><button id="b20i-ed-cancel" style="margin-right:8px;">Cancel</button><button id="b20i-ed-remove" style="background:#7a1f1f;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;margin-right:8px;display:none;">Remove edit</button><button id="b20i-ed-save" style="background:#1b5e20;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;">Save</button></div>';
  ov.appendChild(box);
  document.body.appendChild(ov);
  ov.querySelector('#b20i-ed-cancel').addEventListener('click', () => ov.remove());
  if (!isCustom) {
    getEdits().then((map) => {
      if (map[origName]) {
        const rb = ov.querySelector('#b20i-ed-remove');
        rb.style.display = '';
        rb.addEventListener('click', async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const m = await getEdits();
          const e = m[origName] || {};
          delete m[origName];
          const key = 'b20i-edits|' + currentMonster();
          window.__b20iEdits = window.__b20iEdits || {};
          window.__b20iEdits[currentMonster()] = m;
          try { await browser.storage.sync.set({ [key]: m }); } catch (e) {}
          try { await browser.storage.local.set({ [key]: m }); } catch (e) {}
          ov.remove();
          document.querySelectorAll('.b20i-edit-entry[data-edit-key="' + origName + '"]').forEach((n) => n.remove());
          document.querySelectorAll('strong').forEach((s) => {
            if (s.dataset.b20iEditKey === entryIdOf(origName) && !s.closest('.b20i-edit-entry')) {
              const c = entryContainerOf(s);
              if (c) c.style.display = '';
            }
          });
          applyEdits();
          refreshButtonsFor(origName);
          setTimeout(() => injectButtons(), 50);
        });
      }
    });
  }
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  ov.querySelector('#b20i-ed-save').addEventListener('click', async () => {
    const name = (ov.querySelector('#b20i-ed-name').value || '').trim();
    const body = (ov.querySelector('#b20i-ed-body').value || '').trim();
    if (!name || !body) { alert('Name and description required.'); return; }
    const cleanBody = String(body).replace(/✏️|🗑|📋|⚡|➕/g, '').replace(/\s{2,}/g, ' ').trim();
    if (isCustom) {
      const list = await getCustomEntries(sectionName);
      list[idx] = { name: name, body: cleanBody };
      await setCustomEntries(sectionName, list);
      renderCustomEntries(sectionName, headerEl);
    } else {
      await saveEdit(origName, name, cleanBody);
      await saveEdit(origName, name, cleanBody);
      applyEdits();
      applyEdits();
    }
    ov.remove();
    refreshButtonsFor(name);
    refreshButtonsFor(origName);
    setTimeout(() => injectButtons(), 50);
  });

}

function dedupeSentences(text) {
  const parts = String(text).split(/(?<=[.!?])\s+/);
  const seen = new Set();
  return parts.filter((p) => {
    const k = p.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!k) return false;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).join(' ');
}

function entryIdOf(text) {
  return String(text || '').trim().toLowerCase();
}

function entryContainerOf(strong) {
  let el = strong.parentElement;
  while (el && el.parentElement) {
    const parent = el.parentElement;
    const others = Array.from(parent.querySelectorAll('strong')).filter((s) => !el.contains(s) && /\.$/.test((s.textContent || '').trim()));
    if (others.length) break;
    el = parent;
  }
  return el || strong.parentElement;
}

function applyEdits() {
  if (location.pathname.indexOf('/monsters/') === -1) return;
  getEdits().then((map) => {
    Object.keys(map).forEach((origName) => {
      const e = map[origName];
      let strongs = Array.from(document.querySelectorAll('strong')).filter((s) => s.dataset.b20iEditKey === entryIdOf(origName));
      if (!strongs.length) strongs = Array.from(document.querySelectorAll('strong')).filter((s) => !s.classList.contains('b20i-custom-name') && !s.closest('.b20i-edit-entry') && [origName, e.name].some((n) => entryIdOf(s.textContent) === entryIdOf(n)));
      strongs.forEach((strong) => {
        if (strong.closest('.b20i-edit-entry')) return;
        const container = entryContainerOf(strong);
        if (!container) return;
        let overlay = document.querySelector('.b20i-edit-entry[data-edit-key="' + origName + '"]');
        if (!overlay) {
          const host = container.parentElement || container;
          overlay = document.createElement('div');
          overlay.className = 'b20i-edit-entry';
          overlay.dataset.editKey = origName;
          overlay.style.cssText = 'color:' + EDIT_COLOR + ';';
          const s2 = document.createElement('strong');
          s2.className = 'b20i-custom-name';
          s2.dataset.b20iEditKey = entryIdOf(origName);
          overlay.appendChild(s2);
          const p2 = document.createElement('p');
          overlay.appendChild(p2);
          host.insertBefore(overlay, container.nextSibling);
          addEditButton(s2, origName, () => (overlay.querySelector('p') || {}).textContent || '', false, null, null, -1);
        }
        const s2 = overlay.querySelector('strong');
        const p2 = overlay.querySelector('p');
        if (s2) { s2.textContent = (e.name || origName) + '.'; s2.style.color = EDIT_COLOR; }
        if (p2) { p2.textContent = ' ' + (e.body || ''); p2.style.color = EDIT_COLOR; }
        overlay.style.display = showEdits ? '' : 'none';
        container.style.display = showEdits ? 'none' : '';
      });
    });
    document.querySelectorAll('.b20i-edit-entry').forEach((ov) => {
      const key = ov.dataset.editKey;
      if (!map[key]) { ov.remove(); }
      else ov.style.display = showEdits ? '' : 'none';
    });
    const strongs = Array.from(document.querySelectorAll('strong')).filter((s) => s.dataset.b20iEditKey && !s.closest('.b20i-edit-entry'));
    strongs.forEach((s) => { const cont = entryContainerOf(s); if (cont && map[s.dataset.b20iEditKey]) cont.style.display = showEdits ? 'none' : ''; });
  });
  applyControlsVisibility();
}

function applyControlsVisibility() {
  console.log('[B20I] applyControlsVisibility showControls=', showControls, 'showEdits=', showEdits, 'customEntries=', document.querySelectorAll('.b20i-custom-entry').length);
  document.querySelectorAll('.b20i-sec-add').forEach((b) => { b.style.display = showControls ? '' : 'none'; });
  document.querySelectorAll('.b20i-edit-btn').forEach((b) => { b.style.display = (showControls && showEdits) ? '' : 'none'; });
  document.querySelectorAll('.b20i-edit-entry').forEach((el) => { el.style.display = showEdits ? '' : 'none'; });
  document.querySelectorAll('.b20i-custom-entry').forEach((el) => {
    const sec = el.dataset.section || '';
    const toggleOn = sec === 'BONUS ACTIONS' ? showBonusActions : sec === 'REACTIONS' ? showReactions : sec === 'LEGENDARY ACTIONS' ? showLegendaryActions : true;
    const nativeHeader = Array.from(document.querySelectorAll('h1,h2,h3,h4,[class*="heading"],[class*="section"],[class*="title"]')).find((el) => !(el.closest('.b20i-created-section')) && (el.textContent || '').trim().toUpperCase() === sec);
    const secOn = toggleOn || !!nativeHeader || sec === 'TRAITS' || sec === 'ACTIONS';
    el.style.display = (showEdits && secOn) ? '' : 'none';
  });
  const ed = document.getElementById('b20i-edits-toggle');
  if (ed) ed.style.display = 'inline-flex';
  const ct = document.getElementById('b20i-controls-toggle');
  if (ct) ct.style.display = showEdits ? 'inline-flex' : 'none';
}

function injectMoreToggles() {
  try {
    const anchor = document.getElementById('b20i-popup-toggle');
    if (!anchor) return;
    if (!document.getElementById('b20i-controls-toggle')) {
      const mk = (id, label, get, set) => {
        const wrap = document.createElement('span');
        wrap.id = id;
        wrap.title = label;
        wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:14px;';
        wrap.innerHTML = label + ' <label style="position:relative;display:inline-block;width:34px;height:18px;"><input type="checkbox" style="opacity:0;width:0;height:0;"><span class="b20i-knob" style="position:absolute;inset:0;background:#2b6cb0;border-radius:18px;box-shadow:16px 0 0 0 #fff inset;transition:.2s;"></span></label>';
        anchor.appendChild(wrap);
        const cb = wrap.querySelector('input');
        const knob = wrap.querySelector('.b20i-knob');
        const paint = () => {
          cb.checked = get();
          knob.style.background = get() ? '#2b6cb0' : '#999';
          knob.style.boxShadow = get() ? '16px 0 0 0 #fff inset' : '0 0 0 0 #fff inset';
        };
        paint();
        wrap.querySelector('label').addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          set(!get());
          paint();
          applyControlsVisibility();
          applyEdits();
        });
      };
      mk('b20i-edits-toggle', 'Show edits:', () => showEdits, (v) => {
        showEdits = v;
        if (v) {
          showControls = false;
          try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-controls': false }); } catch (err) {}
          const ct2 = document.getElementById('b20i-controls-toggle');
          if (ct2) {
            const cb2 = ct2.querySelector('input');
            const knob2 = ct2.querySelector('.b20i-knob');
            if (cb2) cb2.checked = false;
            if (knob2) { knob2.style.background = '#999'; knob2.style.boxShadow = '0 0 0 0 #fff inset'; }
          }
        }
        try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-edits': v }); } catch (err) {}
      });
      mk('b20i-controls-toggle', 'Show controls:', () => showControls, (v) => {
        showControls = v;
        try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-controls': v }); } catch (err) {}
      });
      applyControlsVisibility();
    } else {
      applyControlsVisibility();
    }
  } catch (e) { console.error('[B20I] more toggles failed', e); }
}

function addEditButton(anchor, origName, getBody, isCustom, sectionName, headerEl, idx) {
  if (!anchor || !anchor.parentNode) return;
  const strongEl = anchor.tagName === 'STRONG' ? anchor : anchor.querySelector('strong');
  if (strongEl) strongEl.dataset.b20iEditKey = entryIdOf(origName);
  if (anchor.parentNode.querySelector(':scope > .b20i-edit-btn, :scope > div > .b20i-edit-btn')) return;
  const ed = document.createElement('button');
  ed.className = 'b20i-edit-btn';
  ed.textContent = '✏️';
  ed.title = 'Edit ' + origName;
  ed.style.cssText = 'cursor:pointer;background:none;border:none;font-size:11px;margin-left:4px;padding:0;vertical-align:middle;';
  ed.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    openEditDialog(origName, origName, getBody(), isCustom, sectionName, headerEl, idx);
  });
  anchor.parentNode.insertBefore(ed, anchor.nextSibling);
}


let showBonusActions = false;
let showReactions = false;
let showLegendaryActions = false;

function ensureSection(sectionName) {
  const existing = document.querySelector('.b20i-created-section[data-section="' + sectionName + '"]');
  if (existing) return existing.querySelector('h1,h2,h3,h4') || existing;
  let header = findSectionHeader(sectionName, true);
  if (header) return header;
  const actionsHeader = findSectionHeader('ACTIONS', true) || Array.from(document.querySelectorAll('h1,h2,h3,h4,[class*="heading"],[class*="section"],[class*="title"]')).find((el) => (el.textContent || '').trim().toUpperCase().indexOf('ACTION') === 0);
  const host = actionsHeader ? actionsHeader.parentElement : null;
  console.log('[B20I] ensureSection', sectionName, 'host found:', !!host);
  if (!host) return null;
  const div = document.createElement('div');
  div.className = 'b20i-created-section';
  div.dataset.section = sectionName;
  const h = document.createElement('h3');
  h.textContent = sectionName;
  h.style.cssText = 'text-transform:uppercase;border-bottom:1px solid #ccc;margin:12px 0 6px 0;';
  div.appendChild(h);
  if (sectionName === 'LEGENDARY ACTIONS') {
    const after = ['REACTIONS', 'BONUS ACTIONS'].map((s) => sectionBlockAnywhere(s)).filter(Boolean).pop();
    if (after && after.parentElement) { after.parentElement.insertBefore(div, after.nextSibling); return h; }
  }
  const laSection = sectionBlockAnywhere('LEGENDARY ACTIONS');
  if (laSection && laSection.parentElement === host) host.insertBefore(div, laSection);
  else host.appendChild(div);
  return h;
}

function headerTextOf(el) {
  const cl = el.cloneNode(true);
  cl.querySelectorAll('.b20i-sec-add, .b20i-edit-btn, button').forEach((b) => b.remove());
  return (cl.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
}
function nativeSectionHeader(sec) {
  const cands = document.querySelectorAll('h1,h2,h3,h4,h5,h6,div,span,p,section,[class*="heading"],[class*="section"],[class*="title"]');
  return Array.from(cands).find((el) => !el.closest('.b20i-created-section') && el.children.length <= 2 && headerTextOf(el) === sec);
}
function hasNativeSection(sec) {
  return !!nativeSectionHeader(sec);
}
function sectionBlockAnywhere(sec) {
  const created = document.querySelector('.b20i-created-section[data-section="' + sec + '"]');
  if (created) return created;
  const h = nativeSectionHeader(sec);
  if (!h) return null;
  let el = h;
  while (el.parentElement && el.parentElement !== document.body) {
    const parent = el.parentElement;
    const siblingHeaders = Array.from(parent.querySelectorAll('h1,h2,h3,h4,h5,h6,div,span,p,section')).filter((c) => !el.contains(c) && c.children.length <= 2 && ['ACTIONS', 'BONUS ACTIONS', 'REACTIONS', 'LEGENDARY ACTIONS', 'TRAITS'].indexOf(headerTextOf(c)) !== -1);
    if (siblingHeaders.length) break;
    el = parent;
  }
  return el;
}

function applyBAReactVisibility() {
  const nativeMap = { 'BONUS ACTIONS': hasNativeSection('BONUS ACTIONS'), 'REACTIONS': hasNativeSection('REACTIONS'), 'LEGENDARY ACTIONS': hasNativeSection('LEGENDARY ACTIONS') };
  [['b20i-ba-toggle', 'BONUS ACTIONS'], ['b20i-react-toggle', 'REACTIONS'], ['b20i-la-toggle', 'LEGENDARY ACTIONS']].forEach(([id, sec]) => {
    const t = document.getElementById(id);
    if (t) t.style.display = nativeMap[sec] ? 'none' : 'inline-flex';
  });
  [['BONUS ACTIONS', showBonusActions && !nativeMap['BONUS ACTIONS']], ['REACTIONS', showReactions && !nativeMap['REACTIONS']], ['LEGENDARY ACTIONS', showLegendaryActions && !nativeMap['LEGENDARY ACTIONS']]].forEach(([sec, on]) => {
    const created = document.querySelector('.b20i-created-section[data-section="' + sec + '"]');
    if (created) created.style.display = on ? '' : 'none';
    document.querySelectorAll('.b20i-custom-entry[data-section="' + sec + '"]').forEach((el) => { el.style.display = on ? '' : 'none'; });
    if (on) ensureSection(sec);
  });
  const canon = ['ACTIONS', 'BONUS ACTIONS', 'REACTIONS', 'LEGENDARY ACTIONS'];
  const secBlock = (sec) => {
    const created = document.querySelector('.b20i-created-section[data-section="' + sec + '"]');
    if (created) return created;
    const h = findSectionHeader(sec, true);
    if (!h) return null;
    let el = h.parentElement;
    while (el && el.parentElement && el.parentElement !== document.body && el.parentElement.children.length > 1 && !el.parentElement.querySelector(':scope > h1,h2,h3,h4')) {
      el = el.parentElement;
    }
    return el;
  };
  const blocks = canon.map(secBlock).filter(Boolean);
  const byHost = {};
  blocks.forEach((b) => { const h = b.parentElement; if (h) { byHost[h] = byHost[h] || []; byHost[h].push(b); } });
  Object.keys(byHost).forEach((host) => {
    const list = byHost[host];
    if (list.length < 2) return;
    canon.forEach((sec) => { const b = secBlock(sec); if (b && b.parentElement === host) host.appendChild(b); });
  });
  applyControlsVisibility();
}

function injectBAToggles() {
  try {
    const anchor = document.getElementById('b20i-popup-toggle');
    if (!anchor) return;
    if (!document.getElementById('b20i-ba-toggle')) {
      const mk = (id, label, get, set) => {
        const wrap = document.createElement('span');
        wrap.id = id;
        wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:14px;';
        wrap.innerHTML = label + ' <label style="position:relative;display:inline-block;width:34px;height:18px;"><input type="checkbox" style="opacity:0;width:0;height:0;"><span class="b20i-knob" style="position:absolute;inset:0;background:#999;border-radius:18px;box-shadow:0 0 0 0 #fff inset;transition:.2s;"></span></label>';
        anchor.appendChild(wrap);
        const cb = wrap.querySelector('input');
        const knob = wrap.querySelector('.b20i-knob');
        const paint = () => { cb.checked = get(); knob.style.background = get() ? '#2b6cb0' : '#999'; knob.style.boxShadow = get() ? '16px 0 0 0 #fff inset' : '0 0 0 0 #fff inset'; };
        paint();
        wrap.querySelector('label').addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          set(!get()); paint(); applyBAReactVisibility();
        });
      };
      mk('b20i-ba-toggle', 'Show Bonus Actions:', () => showBonusActions, (v) => { showBonusActions = v; try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-ba': v }); } catch (err) {} });
      mk('b20i-react-toggle', 'Show Reactions:', () => showReactions, (v) => { showReactions = v; try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-react': v }); } catch (err) {} });
      mk('b20i-la-toggle', 'Show Legendary Actions:', () => showLegendaryActions, (v) => { showLegendaryActions = v; try { if (browser.storage.session) browser.storage.session.set({ 'b20i-show-la': v }); } catch (err) {} });
    }
    applyBAReactVisibility();
    if (!window.__b20iBAAutoDone) {
      window.__b20iBAAutoDone = true;
      (async () => {
        for (const [sec, key, set] of [['BONUS ACTIONS', 'b20i-show-ba', (v) => { showBonusActions = v; }], ['REACTIONS', 'b20i-show-react', (v) => { showReactions = v; }], ['LEGENDARY ACTIONS', 'b20i-show-la', (v) => { showLegendaryActions = v; }]]) {
          const native = hasNativeSection(sec);
          let hasEntries = native;
          if (!hasEntries) {
            try { const list = await getCustomEntries(sec); hasEntries = list.length > 0; } catch (e) {}
          }
          if (hasEntries) {
            set(true);
            try { if (browser.storage.session) browser.storage.session.set({ [key]: true }); } catch (err) {}
            const t = document.getElementById(sec === 'BONUS ACTIONS' ? 'b20i-ba-toggle' : sec === 'REACTIONS' ? 'b20i-react-toggle' : 'b20i-la-toggle');
            if (t) { const cb = t.querySelector('input'); const knob = t.querySelector('.b20i-knob'); if (cb) cb.checked = true; if (knob) { knob.style.background = '#2b6cb0'; knob.style.boxShadow = '16px 0 0 0 #fff inset'; } }
          }
        }
        applyBAReactVisibility();
      })();
    }
  } catch (e) { console.error('[B20I] ba/react toggles failed', e); }
}

const spellObserver = new MutationObserver((muts) => {
  const seen = new Set();
  const roots = Array.from(document.querySelectorAll('[class*="tooltip"], [class*="popup"], [class*="popover"], [class*="modal"], [role="tooltip"], [class*="details"], [class*="spell-card"], [class*="spell-info"]'));
  muts.forEach((m) => {
    m.addedNodes.forEach((n) => {
      if (n.nodeType === 1 && /CASTING TIME/i.test(n.innerText || '') && /COMPONENTS/i.test(n.innerText || '') && n.innerText.length < 20000) roots.push(n);
      if (n.nodeType === 1 && n.querySelectorAll) n.querySelectorAll('div, section, aside').forEach((c) => {
        if (/CASTING TIME/i.test(c.innerText || '') && /COMPONENTS/i.test(c.innerText || '') && (c.innerText || '').length < 20000) roots.push(c);
      });
    });
  });
  roots.forEach((c) => {
    if (seen.has(c)) return; seen.add(c);
    const spell = parseSpellPopup(c);
    if (spell && !window.__b20iSuppressHover) { console.log('[B20I] popup parsed:', spell.name, 'desc len', (spell.description || '').length); }
    if (spell && spell.description && !window.__b20iSuppressHover) {
      window.__b20iSpells = window.__b20iSpells || {};
      window.__b20iSpells[norm(spell.name)] = spell;
      window.__b20iHovered = window.__b20iHovered || {};
      window.__b20iHovered[norm(spell.name)] = true;
      injectSpellButtons();
    }
  });
});
spellObserver.observe(document.documentElement, { childList: true, subtree: true });

function getSpellAttackMod() {
  const m = document.body.innerText.match(/Spell Attack\s*([+-]?\d+)/i);
  if (m) return m[1];
  const prof = (document.body.innerText.match(/(?:Proficiency Bonus|PB)\s*([+-]?\d+)/i) || [])[1];
  const profNum = prof ? Number(prof) : 2;
  const mods = {};
  ['INT', 'WIS', 'CHA'].forEach((ab) => {
    const txt = document.body.innerText;
    const withMod = txt.match(new RegExp(ab + '\\s*\\d+\\s*\\(([+-]\\d+)\\)'));
    if (withMod) { mods[ab] = Number(withMod[1]); return; }
    const withBare = txt.match(new RegExp(ab + '\\s*([+-]\\d+)'));
    if (withBare) { mods[ab] = Number(withBare[1]); return; }
    const score = txt.match(new RegExp(ab + '\\s*(\\d+)'));
    if (score) mods[ab] = Math.floor((Number(score[1]) - 10) / 2);
  });
  const best = Math.max.apply(null, Object.keys(mods).map((k) => mods[k]).concat([-5]));
  return String(best + profNum);
}

function getAbilityMod(ab) {
  const txt = document.body.innerText;
  const near = txt.match(new RegExp(ab + '[\\s\\S]{0,12}?\\(([+-]\\d+)\\)'));
  if (near) return Number(near[1]);
  const withMod = txt.match(new RegExp(ab + '\\s*\\d+\\s*\\(([+-]\\d+)\\)'));
  if (withMod) return Number(withMod[1]);
  const withBare = txt.match(new RegExp(ab + '\\s*([+-]\\d+)'));
  if (withBare) return Number(withBare[1]);
  const score = txt.match(new RegExp(ab + '\\s*(\\d+)'));
  return score ? Math.floor((Number(score[1]) - 10) / 2) : 0;
}

function getProficiencyBonus() {
  const m = document.body.innerText.match(/(?:Proficiency Bonus|PB)\s*([+-]?\d+)/i);
  return m ? Number(m[1]) : 2;
}

function getSpellSaveDC() {
  const m = document.body.innerText.match(/Spell Save DC\s*(\d+)/i);
  if (m) return m[1];
  const best = Math.max(getAbilityMod('INT'), getAbilityMod('WIS'), getAbilityMod('CHA'));
  return String(8 + best + getProficiencyBonus());
}

function injectSpellButtons() {
  const cache = window.__b20iSpells || {};
  const hovered = window.__b20iHovered || {};
  document.querySelectorAll('a[href*="/spells/"], a[class*="spell"], [class*="spell-link"] a, a[data-spell]').forEach((a) => {
    const name = (a.textContent || '').trim();
    if (!name || name.length > 60) return;
    const nn = norm(name);
    const isHovered = hovered[nn] || Object.keys(hovered).some((h) => nn.includes(h) || (h.length > 2 && h.includes(nn)));
    if (!isHovered) return;
    if (a.dataset.b20iSpellDone) return;
    if (!cache[norm(name)]) return;
    a.dataset.b20iSpellDone = '1';
    const b = document.createElement('button');
    b.className = 'b20i-spell-cast';
    b.textContent = '⚡';
    b.title = 'Cast "' + name + '" via B2R20MR';
    b.style.cssText = 'margin-left:4px;cursor:pointer;background:#c0392b;color:#fff;border:none;border-radius:3px;padding:0 5px;font-size:11px;vertical-align:middle;';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const spell = cache[norm(name)] || { name: name, damages: [], description: '' };
      openSpellDialog(spell);
    });
    a.parentNode.insertBefore(b, a.nextSibling);
  });
}

document.addEventListener('click', () => {
  window.__b20iHovered = {};
  window.__b20iSuppressHover = true;
  document.querySelectorAll('.b20i-spell-cast').forEach((b) => b.remove());
  document.querySelectorAll('a[href*="/spells/"], a[class*="spell"], [class*="spell-link"] a, a[data-spell]').forEach((a) => { delete a.dataset.b20iSpellDone; });
}, true);

document.addEventListener('mouseover', () => {
  window.__b20iSuppressHover = false;
}, true);

const btnObserver = new MutationObserver(() => { injectButtons(); injectToggle(); injectSpellButtons(); });
btnObserver.observe(document.documentElement, { childList: true, subtree: true });
setInterval(() => { injectButtons(); injectToggle(); injectExtraToggle(); injectSpellButtons(); injectSpellPageButton(); injectCreatureSpellMenu(); injectSectionAddButtons(); applyEdits(); injectMoreToggles(); injectBAToggles(); }, 1000);

console.log('[B20I] ddb listener loaded on ' + location.href);

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B2R20MR';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#2b6cb0;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();
