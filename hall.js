// Equipment and records share the game's blocking overlay.
let hallOpener, dailyTimer;
function hideHall() {
  clearInterval(dailyTimer);
  if ($('hall').hidden) return;
  $('modal').hidden = false;
  $('hall').hidden = true;
  $('menu').inert = $('playScreen').inert = false;
  hallOpener?.focus({preventScroll:true});
}

function rewardBalances() {
  return `<div class="wallet" aria-label="Gold"><i></i>${meta.coins}</div>
      <div class="wallet" aria-label="Gems"><i></i>${meta.gems}</div>`;
}

function openHall(title, content, {mandatory=false}={}) {
  clearInterval(dailyTimer);
  const hall = $('hall');
  if (hall.hidden) hallOpener = document.activeElement;
  $('menu').inert = $('playScreen').inert = true;
  $('modal').hidden = true;
  $('panel').hidden = hall.hidden = false;
  hall.innerHTML = `
    <div class="hallTop">
      <h2 id="hallTitle" tabindex="-1">${title}</h2>
      ${mandatory ? '' : '<button id="hallClose" aria-label="Close"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg></button>'}
    </div>
    <div class="balances">${rewardBalances()}</div>
    ${content}`;
  hall.scrollTop = 0;
  if (!mandatory) $('hallClose').onclick = closeModal;
  $(mandatory?'hallTitle':'hallClose').focus({preventScroll:true});
  hall.onkeydown = e => {
    if (!mandatory && e.key === 'Escape') closeModal();
  };
  hall.onclick = e => {
    if (e.target.closest('button')) audio(620,.065);
  };
  const old = g;
  try {
    for (const canvas of hall.querySelectorAll('canvas')) {
      g = canvas.getContext('2d');
      const premium = costumes[canvas.dataset.skin];
      g.translate(81,premium?94:82);
      g.scale(premium?2.45:2.8,premium?2.45:2.8);
      hero(0,canvas.dataset.skin);
    }
  } finally { g = old; }
}

function miniature(name) {
  return `<canvas aria-hidden="true" width="204" height="168" data-skin="${name}"></canvas>`;
}

const heroPrices = {
  Crimson: {gold:300, gems:30},
  Jade: {gold:500, gems:50},
  Royal: {gold:1000, gems:100}
};

function heroes() {
  const names = Object.keys(skins);
  openHall('Heroes',`
    <div class="roster">${names.map(name => `
      <button data-name="${name}" style="--tint:${skins[name]}">
        ${miniature(name)}
        <strong>${name}</strong>
        <span>${!wardrobe.equipped&&name===meta.skin?'Equipped':meta.owned.includes(name)?'Owned':'Locked'}</span>
      </button>`).join('')}
    </div>
    <div id="equipActions"></div>`);
  const cards = $('hall').querySelectorAll('[data-name]');
  function select(name) {
    const owned = meta.owned.includes(name);
    const active = !wardrobe.equipped && name === meta.skin;
    for (const card of cards) card.setAttribute('aria-pressed',card.dataset.name === name);
    const actions = $('equipActions');
    actions.replaceChildren();
    const caption = document.createElement('p');
    caption.textContent = traits[name]+' Applies next run.';
    actions.append(caption);
    function option(label, currency, cost=0) {
      const button = document.createElement('button');
      button.textContent = label;
      button.className = 'hallAction';
      button.disabled = active || (cost > 0 && meta[currency] < cost);
      button.onclick = () => {
        if (!meta.owned.includes(name)) {
          if (!cost || meta[currency] < cost) return;
          meta[currency] -= cost;
          meta.owned.push(name);
        }
        wardrobe.equipped='';
        saveWardrobe();
        meta.skin = name;
        save();
        hud();
        heroes();
        $('hall').querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      actions.append(button);
    }
    if (owned) option(active?'Equipped':'Equip '+name);
    else {
      const {gold, gems} = heroPrices[name];
      option(gold+' gold','coins',gold);
      option(gems+' gems','gems',gems);
    }
  }
  for (const card of cards) card.onclick = () => select(card.dataset.name);
  select(meta.skin);
}

const equipment = [
  {key:'power', name:'Blade', prices:[150,500,1500], label:'Base damage', value:n=>1+n},
  {key:'ring', name:'Ring', prices:[100,400,1200], label:'Pickup and floor gold', value:n=>'+'+10*n+'%'},
  {key:'armor', name:'Armor', prices:[200,650,2000], label:'Max hearts', value:n=>3+n},
  {key:'amulet', name:'Amulet', prices:[100,350,1000], label:'Rerolls per run', value:n=>n},
  {key:'boots', name:'Boots', prices:[100,350,1000], label:'Moves per floor', value:n=>'+'+3*n},
  {key:'helmet', name:'Helmet', prices:[500], label:'Starting shield', value:n=>n?'On':'Off'}
];

function forge() { armory(); }
function armory() {
  if (anim) return;
  openHall('Armory',`
    <div class="gearGrid">
      <button id="armorLink" aria-label="Choose hero">
        ${miniature(wardrobe.equipped||meta.skin)}<strong>${wardrobe.equipped||meta.skin}</strong><span>Heroes ›</span>
      </button>
      ${equipment.map(item => `
        <button data-gear="${item.key}">
          <i></i>${item.name}
          <span></span>
        </button>`).join('')}
    </div>
    <div class="gearStats" aria-live="polite">
      <strong id="gearName"></strong>
      <div class="ranks"></div>
      <p id="gearEffect"></p>
    </div>
    <button id="upgradeGear" class="hallAction"></button>`);
  $('armorLink').onclick = heroes;
  const slots = $('hall').querySelectorAll('[data-gear]');
  const upgrade = $('upgradeGear');
  function select(item) {
    const level = meta[item.key];
    const cap = item.prices.length;
    const maxed = level >= cap;
    const price = item.prices[level];
    for (const slot of slots) {
      const key = slot.dataset.gear;
      slot.setAttribute('aria-pressed',key===item.key);
      slot.querySelector('span').textContent = 'Lv. '+(meta[key]+1);
    }
    $('gearName').textContent = item.name+' · Lv. '+(level+1);
    $('hall').querySelector('.ranks').innerHTML = Array.from({length:cap+1},(_,i)=>
      '<span class="'+(i<=level?'lit':'')+'"></span>').join('');
    $('gearEffect').textContent = item.label+'  '+item.value(level)+(maxed?'':' → '+item.value(level+1));
    upgrade.textContent = maxed?'Maximum level':'Upgrade · '+price+' gold';
    upgrade.disabled = maxed || meta.coins < price;
    upgrade.onclick = () => {
      if (maxed || meta[item.key]!==level || meta.coins<price) return;
      meta.coins -= price;
      meta[item.key]++;
      save();
      hud();
      $('hall').querySelector('.wallet').lastChild.textContent = meta.coins;
      select(item);
    };
  }
  slots.forEach((slot,i) => slot.onclick = () => select(equipment[i]));
  select(equipment[0]);
}

function collection() {
  const xp = meta.xp % 250;
  const records = [['Best floor',meta.best],['High score',meta.high],['Expeditions',meta.runs],
    ['Floors cleared',meta.clears],['Monsters defeated',meta.kills]];
  openHall('Collection',`
    <div class="levelPanel">
      ${miniature(wardrobe.equipped||meta.skin)}
      <div>Level ${1+Math.floor(meta.xp/250)} <span>${xp} / 250 XP</span>
        <div class="levelBar"><i style="width:${xp/2.5}%"></i></div>
      </div>
    </div>
    <p>Earn 25 gold per level and 2 gems every fifth level.</p>
    <dl class="recordsList">${records.map(([label,value])=>`
      <div><dt>${label}</dt><dd>${value.toLocaleString()}</dd></div>`).join('')}
    </dl>
    <button id="rosterLink" class="hallLink">
      <strong>Heroes &nbsp; ${meta.owned.length} / ${Object.keys(skins).length}</strong><span>View ›</span>
      <div>${Object.keys(skins).map(name=>`<div class="${meta.owned.includes(name)?'':'locked'}">${miniature(name)}${name}</div>`).join('')}</div>
    </button>`);
  $('rosterLink').onclick = heroes;
}
