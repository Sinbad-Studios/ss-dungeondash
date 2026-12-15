// A floor clear remains pending until one choice has been applied.
let blessingDraft = null;

function drawBlessings(previous = []) {
  const pool = upgrades.filter(u => rank(u.id)<(u.cap||Infinity) && (u.id !== 'swift' || duration(rank('swift')+1) < duration()));
  if (hp < maxHearts()) pool.push({id:'heal',name:'Healing light'});
  for (let i=pool.length-1;i>0;i--) {
    const j = Math.floor(gameRandom()*(i+1));
    [pool[i],pool[j]] = [pool[j],pool[i]];
  }
  // Prioritize unseen options, even with full hearts or maxed dash speed.
  const fresh = pool.filter(u => !previous.includes(u));
  const repeats = pool.filter(u => previous.includes(u));
  return {offer:[...fresh,...repeats].slice(0,3), selected:null};
}

function blessingEffect(id) {
  const level = rank(id);
  const change = (n,step=1) => n+' → '+(n+step);
  const power=upgrades.find(u=>u.id===id);
  if (power?.symbol) return [power.desc, power.cap===1?'':change(level)];
  switch (id) {
    case 'blade': return ['Hit damage',change(bladePower())];
    case 'blast': return ['Splash damage on kill',change(level)];
    case 'fortune': return ['Extra gold per floor',change(level*5,5)];
    case 'combo': return ['Base points per kill',change(100+level*50,50)];
    case 'swift': return ['Dash speed','+'+Math.round((duration()/duration(level+1)-1)*100)+'%'];
    case 'heal': return ['Hearts',change(hp)];
  }
}

function nextFloor(rerolled = false) {
  if (!won) return;
  const draft = blessingDraft ??= drawBlessings();
  const adLeft = challenge()?0:adRerollLimit-runRewards.adRerolls;
  openHall('Choose a blessing', `
    <div id="blessingPicker">
      <div class="blessingPrompt">
        <strong>Floor ${floor} cleared${lostHeart?'':' · ★ Flawless'}</strong>
        ${journey.bonus ? '<strong>'+journey.bonus+'</strong>' : ''}
        <span><span id="floorGold" style="display:inline-block">+${earned} gold</span> &nbsp; · &nbsp; +${50+floor*10} XP &nbsp; · &nbsp; ${score.toLocaleString()} pts</span>
      </div>
      <div class="blessingCards" role="group" aria-label="Available blessings">
        ${draft.offer.map(({id,name}) => {
          const [effect,value] = blessingEffect(id);
          const link = !rank(id) && synergies.find(([a,b]) =>
            (a===id && rank(b)) || (b===id && rank(a)));
          return `
          <button data-boon="${id}" ${link?'data-synergy':''} aria-pressed="false">
            ${blessingArt(id)}
            <span class="blessingCopy">
              <small>${link?'★ '+link[2]:id==='heal'?'Instant':rank(id)?'Lv. '+rank(id)+' → '+(rank(id)+1):'New · Lv. 1'}</small>
              <strong>${name}</strong>
              <span>${effect}</span>
              <b>${value}</b>
            </span>
            <span class="pickMark" aria-hidden="true"></span>
          </button>`}).join('')}
      </div>
      ${rerollsLeft || adLeft ? `<button id="rollBlessings">
        <span aria-hidden="true">↻</span> Reroll <small>${rerollsLeft ? rerollsLeft+' free left' : 'Test ad · '+adLeft+' left'}</small>
      </button>` : ''}
      <button id="takeBlessing" class="hallAction" disabled></button>
    </div>`, {mandatory:true});
  const picker = $('blessingPicker');
  if (!rerolled) currencyTrail(rewardCenter(c),$('floorGold'),6);
  picker.classList.toggle('rerolled',rerolled);
  const cards = picker.querySelectorAll('[data-boon]');
  const confirm = $('takeBlessing');
  function select(choice) {
    if (draft.committing) return;
    draft.selected = choice;
    save();
    cards.forEach((card,i) => card.setAttribute('aria-pressed',draft.offer[i]===choice));
    confirm.disabled = !choice;
    confirm.textContent = choice ? 'Descend to floor '+(floor+1)+' ›' : 'Select a blessing';
  }
  cards.forEach((card,i) => card.onclick = () => select(draft.offer[i]));
  select(draft.selected);

  if ($('rollBlessings')) $('rollBlessings').onclick = () => {
    if (draft.committing || blessingDraft !== draft) return;
    function reroll() {
      if (draft.committing || blessingDraft !== draft) return;
      if (rerollsLeft) rerollsLeft--;
      else if (runRewards.adRerolls<adRerollLimit) runRewards.adRerolls++;
      else return;
      blessingDraft = drawBlessings(draft.offer);
      nextFloor(true);
    }
    if (rerollsLeft) reroll();
    else if (adLeft) simulatedAd('Refresh the three blessing choices.',reroll);
  };
  confirm.onclick = () => {
    if (!won || blessingDraft !== draft || !draft.selected || draft.committing) return;
    draft.committing = true;
    picker.inert = true;
    if (reducedMotion.matches) return applyBlessing();
    const chosen = picker.querySelector('[aria-pressed=true]');
    picker.classList.add('committing');
    vibrate(18);
    const fallback = setTimeout(applyBlessing, 450);
    chosen.addEventListener('animationend', event => {
      if (event.animationName !== 'blessingTaken') return;
      clearTimeout(fallback);
      applyBlessing();
    });
  };

  function applyBlessing() {
    if (blessingDraft !== draft || !won) return;
    const {id} = draft.selected;
    if (id==='heal') hp = Math.min(maxHearts(),hp+1);
    else build[id] = rank(id)+1;
    if(id==='vigor') hp=Math.min(maxHearts(),hp+1);
    eventCount('blessing_'+id);
    base = score;
    floor++;
    blessingDraft = null;
    closeModal();
    load(true);
    if (testMode) testTools.checkpoint('Generated floor');
  }
}
