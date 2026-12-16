function relay(request) {
  if (!request || request.action !== 'roll') return;
  const msg = {
    cmd: 'npcDescription',
    data: {
      name: request.name,
      type: request.type,
      attackSource: request['attack-source'] || '',
      characterName: (request.character && request.character.name) || '',
      characterType: (request.character && request.character.type) || '',
      description: typeof request.description === 'string' ? request.description : '',
      hasAttackRoll: !!(request.rollAttack && request['to-hit'] !== undefined),
      hasSaveDc: request['save-dc'] !== undefined,
      hasDamage: Array.isArray(request.damages) && request.damages.length > 0
    }
  };
  console.log('[B20I] DDB roll event: ' + JSON.stringify(msg.data).slice(0, 300));
  browser.runtime.sendMessage(msg).catch(() => {});
}

document.addEventListener('Beyond20_roll', (event) => {
  if (event.detail && event.detail[0]) relay(event.detail[0]);
});

document.addEventListener('Beyond20_RenderedRoll', (event) => {
  const rendered = event.detail && event.detail[0];
  if (rendered && rendered.request) relay(rendered.request);
});

console.log('[B20I] ddb listener loaded on ' + location.href);
