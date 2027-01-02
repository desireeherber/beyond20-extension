const LOGS = [];

function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch (e) {
    return String(value);
  }
}

function log(message, data) {
  const line = '[B20I] ' + message + (data !== undefined ? ' ' + safeStringify(data) : '');
  LOGS.push(new Date().toISOString() + ' ' + line);
  console.log(line);
}

function downloadLogs() {
  const blob = new Blob([LOGS.join('\n') + '\n'], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'b20i-debug-log.txt';
  (document.body || document.documentElement).appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

function stripHtml(text) {
  return String(text).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function escapeTemplate(text) {
  return String(text).replace(/\n/g, '&#13;').replace(/[{}()%@&?"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
}

function parseAttackBonus(desc) {
  const m = String(desc).match(/(?:Attack Roll|Spell Attack):\*?\s*([+-]?\d+)/i);
  return m ? m[1] : null;
}

function parseDamage(desc) {
  const out = [];
  const re = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\)?\s*([A-Za-z]+)\s+damage/gi;
  let m;
  while ((m = re.exec(String(desc)))) {
    out.push({ roll: m[1].replace(/\s+/g, ''), type: m[2] });
  }
  return out;
}

function parseAttackInfo(desc) {
  const m = String(desc).match(/(?:(Melee|Ranged)\s+)?([A-Za-z]+)\s+Attack:\*?\s*(?:to hit,?\s*)?\**\s*([+-]?\d+)/i);
  if (!m) return null;
  const nameM = String(desc).match(/\*\*\*([^*]+?)\s*\.\s*\*\*\*/);
  return {
    name: nameM ? nameM[1].trim() : null,
    range: m[1] || '',
    type: m[2],
    bonus: m[3]
  };
}

function buildChatText(name, monster, desc) {
  return '&{template:traits} {{name=' + escapeTemplate(name || '') +
    '}} {{source=' + escapeTemplate(monster) +
    '}} {{description=' + escapeTemplate(desc) + '}}';
}

function descToMarkdown(html) {
  let t = String(html || '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]*>/g, '');
  t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return t.trim();
}

let npcNames = [];
let posting = false;
let use5eAttack = false;

browser.storage.sync.get({ npcNames: [], use5eAttack: false }).then((cfg) => {
  npcNames = cfg.npcNames || [];
  use5eAttack = !!cfg.use5eAttack;
});
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync') {
    if (changes.npcNames) npcNames = changes.npcNames.newValue || [];
    if (changes.use5eAttack) use5eAttack = !!changes.use5eAttack.newValue;
  }
});

function isNpcData(d) {
  if (d.isMonster) return true;
  const src = String(d.attackSource || '').toLowerCase();
  if (src.indexOf('monster') !== -1 || src.indexOf('npc') !== -1) return true;
  const ctype = String(d.characterType || '').toLowerCase();
  if (ctype === 'monster' || ctype === 'vehicle') return true;
  const name = String(d.characterName || '').toLowerCase();
  return npcNames.some((n) => n.trim().toLowerCase() === name);
}

function postPlainChat(text) {
  const chat = document.getElementById('textchat-input');
  if (!chat) return false;
  const txt = chat.querySelector('textarea');
  const btn = chat.querySelector('button');
  if (!txt || !btn) return false;
  const old = txt.value;
  txt.value = text;
  btn.click();
  txt.value = old;
  return true;
}

function postChat(text, whisper) {
  return postPlainChat(whisper ? '/w gm ' + text : text);
}

browser.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.cmd === 'dumpLogs') {
    downloadLogs();
    return Promise.resolve(true);
  }
  if (msg.cmd === 'npcAttack') {
    const d = msg.data || {};
    log('npcAttack received, crit=' + d.crit + ' bonus=' + d.bonus + ' saveDc=' + d.saveDc);
    const bonus = String(d.bonus || '+0');
    const digits = bonus.replace(/^[+-]/, '');
    const sign = bonus.charAt(0) === '-' ? '-' : '+';
    const name = stripHtml(d.name || 'Attack');
    const monster = stripHtml(d.characterName || '');
    const damages = Array.isArray(d.damages) && d.damages.length
      ? d.damages
      : parseDamage(String(d.damageText || ''));
    const extraMod = String(d.extraMod || '').trim().replace(/(\d+d\d+)/g, '$1cs0cf0');
    const modSuffix = extraMod ? (extraMod.charAt(0) === '-' ? extraMod : '+' + extraMod) : '';
    let text;
    if (d.bonus || d.attackType === 'attack') {
      const bonus = String(d.bonus || '+0');
      const digits = bonus.replace(/^[+-]/, '');
      const sign = bonus.charAt(0) === '-' ? '-' : '+';
      const crit = String(d.crit || '20');
      const adv = String(d.adv || 'normal');
      const advLabel = adv === 'adv' ? ' (advantage)' : adv === 'dis' ? ' (disadvantage)' : '';
      const atkRoll = '[[1d20cs>' + crit + 'cf=1' + sign + digits + modSuffix + ']]';
      let rollFields;
      if (adv === 'adv') rollFields = ' {{r1=' + atkRoll + '}} {{r2=' + atkRoll + '}} {{advantage=1}}';
      else if (adv === 'dis') rollFields = ' {{r1=' + atkRoll + '}} {{r2=' + atkRoll + '}} {{disadvantage=1}}';
      else rollFields = ' {{r1=' + atkRoll + '}} {{normal=1}} {{r2=' + atkRoll + '}}';
      text = '&{template:npcaction} {{attack=1}} {{name=' + escapeTemplate(monster) +
        '}} {{rname=' + escapeTemplate(name + advLabel) + '}}' + rollFields;
      const descText = descToMarkdown(String(d.description || ''));
      if (descText) {
        text += ' {{description=' + escapeTemplate(descText) + '}}';
      }
      if (d.athigherlevels) {
        text += ' {{athigherlevels=' + escapeTemplate(descToMarkdown(String(d.athigherlevels))) + '}}';
      }
      if (damages.length) {
        text += ' {{damage=1}} {{dmg1flag=1}} {{dmg1=[[' + damages[0].roll + ']]}} {{dmg1type=' + damages[0].type + '}} {{crit1=[[' + damages[0].roll.replace(/[+-]\d+$/, '') + ']]}}';
        if (damages[1]) {
          text += ' {{dmg2flag=1}} {{dmg2=[[' + damages[1].roll + ']]}} {{dmg2type=' + damages[1].type + '}} {{crit2=[[' + damages[1].roll.replace(/[+-]\d+$/, '') + ']]}}';
        }
      }
    } else if (d.saveDc || d.attackType === 'save') {
      text = '&{template:dmg} {{rname=' + escapeTemplate(name) + '}} {{charname=' + escapeTemplate(monster) +
        '}} {{save=1}} {{saveattr=' + escapeTemplate(String(d.saveAttr || '')) +
        '}} {{savedc=' + escapeTemplate(String(d.saveDc)) + '}}';
      const descText = descToMarkdown(String(d.description || ''));
      if (descText) {
        text += ' {{desc=' + escapeTemplate(descText) + '}}';
      }
    } else {
      text = '&{template:spell} {{charname=' + escapeTemplate(monster) + '}} {{name=' + escapeTemplate(name) + '}}';
      const lvlSchool = [String(d.level || ''), String(d.school || '')].filter(Boolean).join(' ');
      if (lvlSchool) text += ' {{level=' + escapeTemplate(lvlSchool) + '}}';
      if (d.castingTime) text += ' {{castingtime=' + escapeTemplate(String(d.castingTime)) + '}}';
      if (d.range) text += ' {{range=' + escapeTemplate(String(d.range)) + '}}';
      if (d.components) text += ' {{v=1}} {{components=' + escapeTemplate(String(d.components)) + '}}';
      if (d.duration) text += ' {{duration=' + escapeTemplate(String(d.duration)) + '}}';
      const descText = descToMarkdown(String(d.description || ''));
      if (descText) {
        text += ' {{description=' + escapeTemplate(descText) + '}}';
      }
      if (d.athigherlevels) {
        text += ' {{athigherlevels=' + escapeTemplate(descToMarkdown(String(d.athigherlevels))) + '}}';
      }
    }
    if (damages.length && d.saveDc) {
      const dmgList = damages.map((x) => ({ roll: x.roll, type: x.type }));
      text += ' {{damage=1}} {{dmg1flag=1}} {{dmg1=[[' + dmgList[0].roll + ']]}} {{dmg1type=' + dmgList[0].type + '}} {{crit1=[[' + dmgList[0].roll.replace(/[+-]\d+$/, '') + ']]}}';
      if (dmgList[1]) {
        text += ' {{dmg2flag=1}} {{dmg2=[[' + dmgList[1].roll + ']]}} {{dmg2type=' + dmgList[1].type + '}} {{crit2=[[' + dmgList[1].roll.replace(/[+-]\d+$/, '') + ']]}}';
      }
    }
    log('posting attack roll: ' + text);
    setTimeout(() => {
      posting = true;
      const ok = postChat(text, d.whisper);
      posting = false;
      log('attack post result: ' + ok);
    }, 300);
    return Promise.resolve(true);
  }
  if (msg.cmd === 'npcDescription') {
    const d = msg.data || {};
    log('roll info received:', d);
    if (isNpcData(d) && stripHtml(d.description || '')) {
      const monster = stripHtml(d.characterName || '');
      let desc = descToMarkdown(d.description || '');
      desc = desc.replace(/#[\s\S]*?#/g, '').replace(/\n{2,}/g, '\n').trim();
      const entryName = stripHtml(d.name || '');
      if (entryName) {
        const esc = entryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        desc = desc.replace(new RegExp('^\\**\\s*' + esc + '\\s*\\**\\.?\\s*', 'i'), '');
      }
      const text = buildChatText(entryName, monster, desc);
      log('posting NPC description for ' + d.name);
      setTimeout(() => {
        posting = true;
        const ok = postChat(text, d.whisper);
        posting = false;
        log('description post result: ' + ok + ' text: ' + text.slice(0, 200));
      }, 300);
    } else {
      log('skipped (not NPC or no description): ' + d.name);
    }
  }
});

log('content script loaded on ' + location.href);

browser.storage.local.get({ b20iActions: {} }).then((d) => {
  log('stored monster actions: ' + Object.keys(d.b20iActions || {}).length);
});

browser.storage.sync.get({ npcNames: [] }).then((cfg) => {
  npcNames = cfg.npcNames || [];
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.npcNames) {
    npcNames = changes.npcNames.newValue || [];
  }
});

(function badge() {
  const b = document.createElement('div');
  b.id = 'b20i-badge';
  b.textContent = 'B2R20MR';
  b.style.cssText = 'position:fixed;bottom:4px;right:4px;z-index:99999;background:#2b6cb0;color:#fff;font:11px sans-serif;padding:2px 6px;border-radius:3px;';
  (document.body || document.documentElement).appendChild(b);
})();
