// Local simulations only. No advertising SDK, checkout, network calls or payment data.
const adRerollLimit = 2;
function freshRunRewards() {
  return {gold:0,revived:false,adRerolls:0,doubled:false,ended:false};
}
let runRewards = freshRunRewards();

function simulate({title,description,accept,kind='ad',complete}) {
  if (document.querySelector('#simulation')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'simulation';
  dialog.setAttribute('aria-labelledby','simulationTitle');
  dialog.innerHTML = `
    <small>${kind==='ad'?'Simulated ad':kind==='purchase'?'Test purchase':'In-game currency'}</small>
    <h2 id="simulationTitle"></h2>
    <p></p>
    <div role="status">${kind==='currency'?'Uses your earned gems.':'Simulation only. No real charge.'}</div>
    <button id="completeSimulation" class="paidAction"></button>
    <button id="cancelSimulation">Cancel</button>
    ${kind==='currency'?'':'<button id="failSimulation">Simulate failure</button>'}`;
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = description;
  dialog.querySelector('.paidAction').textContent = accept;
  $('game').append(dialog);
  let settled = false;
  function finish(success) {
    if (settled) return;
    settled = true;
    dialog.close();
    dialog.remove();
    if (success) complete();
  }
  dialog.oncancel = e => {e.preventDefault();finish(false)};
  dialog.onkeydown = e => e.stopPropagation();
  $('completeSimulation').onclick = () => finish(true);
  $('cancelSimulation').onclick = () => finish(false);
  if ($('failSimulation')) $('failSimulation').onclick = () => {
    settled = true;
    dialog.querySelector('[role=status]').textContent = 'Simulation failed. Nothing changed.';
    $('completeSimulation').hidden = $('failSimulation').hidden = true;
    $('cancelSimulation').textContent = 'Back';
    $('cancelSimulation').focus();
    $('cancelSimulation').onclick = () => {dialog.close();dialog.remove()};
    dialog.oncancel = e => {e.preventDefault(); dialog.close();dialog.remove()};
  };
  dialog.showModal();
}

function simulatedAd(description,complete) {
  simulate({title:'Reward preview',description,accept:'Complete test ad',complete});
}

function creditRunGold(amount) {
  runRewards.gold += amount;
  meta.coins += amount;
}

// Search actual dash stops so a revive never teleports into an isolated pocket.
function revivePosition() {
  const stops = [{...layout.start}];
  const seen = new Set([key(layout.start.x,layout.start.y)]);
  const board = {...layout,crateKeys:crates};
  const occupied = new Set(enemies.map(e=>key(e.x,e.y)));
  const unsafe = new Set([...threats,...(layout.spikes||[]),...enemies.map(e=>e.dest).filter(Boolean)].map(o=>key(o.x,o.y)));
  let fallback;
  for (const cell of stops) {
    const k = key(cell.x,cell.y);
    if (!occupied.has(k)) {
      if (!unsafe.has(k)) return cell;
      fallback ??= cell;
    }
    for (const dir of dirs) {
      const end = slide(board,cell.x,cell.y,...dir).at(-1);
      if (end && !seen.has(key(end.x,end.y))) {
        seen.add(key(end.x,end.y));
        stops.push({x:end.x,y:end.y});
      }
    }
  }
  shield = true;
  return fallback || {...p};
}

function endRun(reason) {
  if (failed || won) return;
  resolvingTurn=false;
  failed = true;
  meta.high = Math.max(meta.high,score);
  save();
  const run = runRewards;
  if (run.revived || challenge()) return expeditionResults();
  openHall('Second chance',`
    <p>${reason} Floor ${floor} · ${score.toLocaleString()} points</p>
    <div class="rewardBox">
      <strong>${hp<maxHearts()?"+"+Math.min(2,maxHearts()-hp)+" hearts · ":""}+15 moves</strong>
      <p>Keep your score and blessings. One revive per run.</p>
    </div>
    <button class="hallAction" id="reviveAd">Revive · Test ad</button>
    <button class="simOption" id="reviveGems" ${meta.gems<20?'disabled':''}>Revive · 20 gems</button>
    <button class="simOption" id="endExpedition">End expedition</button>`,{mandatory:true});
  function revive(cost) {
    if (run!==runRewards || run.revived || run.ended || !failed || meta.gems<cost) return;
    run.revived = true;
    meta.gems -= cost;
    hp = Math.min(maxHearts(),hp+2);
    limit += 15;
    p = revivePosition();
    combo = 0;
    failed = false;
    save();
    closeModal();
    warn();
    hud();
    if (!enemies.length) clearFloor();
    else showDashMessage('Revived!');
  }
  $('reviveAd').onclick = () => simulatedAd('Revive with up to 2 more hearts and 15 extra moves.',()=>revive(0));
  $('reviveGems').onclick = () => simulate({kind:'currency',title:'Revive?',description:'Spend 20 gems to revive on this floor.',accept:'Spend 20 gems',complete:()=>revive(20)});
  $('endExpedition').onclick = expeditionResults;
}

function expeditionResults() {
  const run = runRewards;
  if (!failed) return;
  if (!run.ended && !testMode) window.Playtest?.progress(floor,'game over');
  run.ended = true;
  save();
  openHall('Expedition ended',`
    <p>Floor ${floor} · ${score.toLocaleString()} points</p>
    <div class="rewardBox">
      <strong>${run.gold*(run.doubled?2:1)} gold collected</strong>
      <p>${run.doubled?'Double gold claimed!':journey.clears+' floors · '+journey.kills+' kills'}</p>
    </div>
    ${run.gold && !run.doubled && !challenge()?`<button class="simOption" id="doubleGold">Test ad · +${run.gold} gold (2×)</button>`:''}
    <button class="hallAction" id="again">New expedition</button>
    <button class="simOption" id="exitResults">Main menu</button>`,{mandatory:true});
  if ($('doubleGold')) $('doubleGold').onclick = () => simulatedAd('Add '+run.gold+' gold to double this expedition’s earnings.',()=>{
    if (run!==runRewards || run.doubled || !failed) return;
    run.doubled = true;
    grantReward(run.gold,0,$("doubleGold"));
    expeditionResults();
  });
  $('again').onclick = newRun;
  $('exitResults').onclick = showMenu;
}

// Keep simulated purchases separate from the regular hero and currency save.
const wardrobeKey = SAVE+'-test-wardrobe';
const costumes = {
  Dawnstar:{plate:'#ffb557',trim:'#fff4ab',cloth:'#8135af',eyes:'#72ffeb'},
  Sunforge:{plate:'#ffbf42',trim:'#fff0a1',cloth:'#b73541',eyes:'#ffcf63'},
  Glacier:{plate:'#74dcf2',trim:'#edffff',cloth:'#4d69de',eyes:'#a6faff'},
  Eclipse:{plate:'#7766b6',trim:'#ccb2fb',cloth:'#382858',eyes:'#ff99cc'}
};
let wardrobe = {owned:[],equipped:''};
try {
  const data = JSON.parse(localStorage.getItem(wardrobeKey));
  if (data && Array.isArray(data.owned)) {
    wardrobe.owned = Object.keys(costumes).filter(name=>data.owned.includes(name));
    if (wardrobe.owned.includes(data.equipped)) wardrobe.equipped=data.equipped;
  }
} catch {}
function saveWardrobe() {
  try { localStorage.setItem(wardrobeKey,JSON.stringify(wardrobe)); } catch {}
}
