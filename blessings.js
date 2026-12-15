// A floor clear remains pending until one choice has been applied.
let blessingDraft = null;

function drawBlessings(previous = []) {
  const pool = upgrades.filter(u => u.id !== 'swift' || duration(rank('swift')+1) < duration());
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
  switch (id) {
    case 'blade': return ['Hit damage',change(1+meta.power+level)];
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
  openHall('Choose a blessing', `
    <div id="blessingPicker">
      <div class="blessingPrompt">
        <strong>Floor ${floor} cleared${lostHeart?'':' · ★ Flawless'}</strong>
        <span>+${earned} gold &nbsp; · &nbsp; +${50+floor*10} XP &nbsp; · &nbsp; ${score.toLocaleString()} pts</span>
      </div>
      <div class="blessingCards" role="group" aria-label="Available blessings">
        ${draft.offer.map(({id,name}) => {
          const [effect,value] = blessingEffect(id);
          return `
          <button data-boon="${id}" aria-pressed="false">
            <i aria-hidden="true"></i>
            <span class="blessingCopy">
              <small>${id==='heal'?'Instant':rank(id)?'Lv. '+rank(id)+' → '+(rank(id)+1):'New · Lv. 1'}</small>
              <strong>${name}</strong>
              <span>${effect}</span>
              <b>${value}</b>
            </span>
            <span class="pickMark" aria-hidden="true"></span>
          </button>`}).join('')}
      </div>
      ${meta.amulet ? `<button id="rollBlessings" ${rerollsLeft?'':'disabled'}>
        <span aria-hidden="true">↻</span> Reroll <small>${rerollsLeft} left this run</small>
      </button>` : ''}
      <button id="takeBlessing" class="hallAction" disabled></button>
    </div>`, {mandatory:true});
  const picker = $('blessingPicker');
  picker.classList.toggle('rerolled',rerolled);
  const cards = picker.querySelectorAll('[data-boon]');
  const confirm = $('takeBlessing');
  function select(choice) {
    if (draft.committing) return;
    draft.selected = choice;
    cards.forEach((card,i) => card.setAttribute('aria-pressed',draft.offer[i]===choice));
    confirm.disabled = !choice;
    confirm.textContent = choice ? 'Descend to floor '+(floor+1)+' ›' : 'Select a blessing';
  }
  cards.forEach((card,i) => card.onclick = () => select(draft.offer[i]));
  select(draft.selected);

  if ($('rollBlessings')) $('rollBlessings').onclick = () => {
    if (draft.committing || !rerollsLeft || blessingDraft !== draft) return;
    rerollsLeft--;
    blessingDraft = drawBlessings(draft.offer);
    nextFloor(true);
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
    base = score;
    floor++;
    blessingDraft = null;
    closeModal();
    load(true);
    if (testMode) testTools.checkpoint('Generated floor');
  }
}
