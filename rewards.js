const dailyGold = 50;
const dailyGems = 5;
const questGems = 2;

function rewardAmounts(gold, gems) {
  return `<div class="payout">
    <span class="wallet"><i></i>${gold} gold</span>
    <span class="wallet"><i></i>${gems} gems</span>
  </div>`;
}

function grantReward(gold, gems) {
  meta.coins += gold;
  meta.gems += gems;
  save();
  hud();
  audio(960,.24);
}

// Counters and claimed tiers are lifetime totals. Extra progress carries forward.
const questGroups = [
  {name:'Journey', goals:[
    ['kills','Monster hunter','Monsters defeated',25,40],
    ['clears','Dungeon explorer','Floors cleared',5,60],
    ['runs','Adventurer','Runs started',3,30]
  ]},
  {name:'Explore', goals:[
    ['pickups','Treasure seeker','Items collected',12,35],
    ['cratesBroken','Crate breaker','Crates smashed',5,45],
    ['warps','Portal hopper','Portal trips',8,35]
  ]},
  {name:'Skill', goals:[
    ['multiKills','Chain reaction','Dashes with 2+ kills',5,50],
    ['blocks','Guardian','Hits blocked by shields',4,40],
    ['flawless','Untouchable','Floors without losing HP',3,60]
  ]}
];

function questTarget(id,step) {
  return step*((meta.quests[id]||0)+1);
}
function groupReady(group) {
  return group.goals.some(([id,,,step]) => meta[id]>=questTarget(id,step));
}

function quests() {
  openHall('Quests', `
    <div class="questTabs" role="group" aria-label="Quest category"></div>
    <div class="questBoard"></div>
    <div id="questNote" role="status">Milestones repeat across runs.</div>`);
  const tabs = $('hall').querySelector('.questTabs');
  const board = $('hall').querySelector('.questBoard');
  function render(group) {
    tabs.replaceChildren();
    for (const category of questGroups) {
      const tab = document.createElement('button');
      tab.textContent = category.name;
      tab.setAttribute('aria-pressed',category===group);
      if (groupReady(category)) {
        tab.className = 'ready';
        tab.setAttribute('aria-label',category.name+', rewards available');
      }
      tab.onclick = () => {
        render(category);
        $('questNote').textContent = 'Milestones repeat across runs.';
        tabs.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      tabs.append(tab);
    }
    board.replaceChildren();
    for (const [id,name,label,step,gold] of group.goals) {
      const goal = questTarget(id,step);
      const count = Math.min(meta[id],goal);
      const card = document.createElement('section');
      card.className = 'questCard';
      card.dataset.goal = id;
      card.innerHTML = `
        <h3>${name}</h3>
        <div class="goalLine">${label} <strong>${count} / ${goal}</strong></div>
        <div class="questTrack"><i style="width:${100*count/goal}%"></i></div>
        ${rewardAmounts(gold,questGems)}
        <button class="hallAction" ${count<goal?'disabled':''}>${count<goal?'In progress':'Claim'}</button>`;
      const button = card.querySelector('button');
      button.onclick = () => {
        if (questTarget(id,step)!==goal || meta[id]<goal) return;
        meta.quests[id] = goal/step;
        grantReward(gold,questGems);
        $('hall').querySelector('.balances').innerHTML = rewardBalances();
        render(group);
        $('questNote').textContent = name+' · +'+gold+' gold · +'+questGems+' gems';
        tabs.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      board.append(card);
    }
  }
  render(questGroups.find(groupReady) || questGroups[0]);
}

function daily() {
  const day = rewardDay();
  const claimed = meta.daily === day;
  $('dailyNav').classList.toggle('ready',!claimed);
  openHall('Daily treasure', `
    <div class="treasureStage ${claimed?'collected':''}">
      <i class="treasureIcon"></i>
      <strong>${claimed?'Treasure collected!':"Today’s reward"}</strong>
      ${rewardAmounts(dailyGold,dailyGems)}
    </div>
    <p id="dailyReset">A new treasure arrives at midnight.</p>
    <button class="hallAction" id="claimDaily" ${claimed?'disabled':''}>
      ${claimed?'Claimed today':'Claim treasure'}
    </button>`);
  $('claimDaily').onclick = () => {
    const today = rewardDay();
    if (meta.daily === today) return;
    meta.daily = today;
    grantReward(dailyGold,dailyGems);
    if (testMode) testTools.showDaily();
    else daily();
  };
  if (!claimed || testMode) return;
  function tick() {
    if (rewardDay() !== day) return daily();
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24,0,0,0);
    const seconds = Math.ceil((midnight-now)/1000);
    const digits = [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60];
    $('dailyReset').textContent = 'Next treasure in '+digits.map(n=>String(n).padStart(2,'0')).join(':');
  }
  dailyTimer = setInterval(tick,1000);
  tick();
}

// Keep the lobby badge current when a session spans midnight.
function scheduleDailyBadge() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24,0,0,0);
  setTimeout(() => {
    $('dailyNav').classList.toggle('ready',meta.daily !== rewardDay());
    scheduleDailyBadge();
  },midnight-now+100);
}
scheduleDailyBadge();
