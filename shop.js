// All prices are examples. simulate() never contacts a payment or advertising service.
const gemPacks = [
  {name:'Pouch', gems:100, price:'$0.99'},
  {name:'Satchel', gems:550, price:'$4.99'},
  {name:'Chest', gems:1200, price:'$9.99'},
  {name:'Vault', gems:2500, price:'$19.99'},
  {name:'Dragon’s hoard', gems:6500, price:'$49.99'}
];
const starterPack = {name:'Starter pack', coins:500, gems:300, price:'$2.99'};
const shopTabs = ['Offers','Gems','Skins'];

function offersFor(day) {
  const rotation = Math.floor(Date.parse(day)/86400000) % 3;
  return [
    {id:'free',name:'Daily gift',coins:[30,40,50][rotation],kind:'free',label:'Free'},
    {id:'video',name:'Gem drop',gems:[5,7,6][rotation],kind:'ad',label:'Test ad'},
    {id:'trade',name:'Gold exchange',coins:[500,300,400][rotation],kind:'currency',cost:[50,25,35][rotation]},
    {id:'bundle',name:'Daily bundle',coins:[150,200,100][rotation],gems:[60,50,70][rotation],price:'$0.99'}
  ];
}

function shopReward(item) {
  return [item.coins && item.coins+' gold',item.gems && item.gems.toLocaleString('en-US')+' gems'].filter(Boolean).join(' + ');
}

function offerClaimed(id,day) {
  return meta.shopDay===day && meta.shopClaims?.includes(id);
}

function offersPage(day) {
  const claimed = !!meta.starterPack;
  return `
    <button id="starterPack" ${claimed?'disabled':''}>
      ${miniature('Dawnstar')}
      <span><small>ONE TIME ONLY</small><strong>Starter pack</strong>
        Dawnstar skin<br>${shopReward(starterPack)}
      </span>
      <b>${claimed?'Owned':starterPack.price}</b>
    </button>
    <div class="offersHeading">Daily offers <span id="shopClock"></span></div>
    <div class="dailyGrid">
      ${offersFor(day).map(item=>{
        const taken=offerClaimed(item.id,day);
        return `<button data-offer="${item.id}" ${taken?'disabled':''}>
          <i aria-hidden="true"></i><strong>${item.name}</strong>
          <span>${shopReward(item)}</span>
          <b>${taken?'Claimed':item.cost?item.cost+' gems':item.label||item.price}</b>
        </button>`;
      }).join('')}
    </div>`;
}

function gemsPage() {
  return `<div class="gemGrid">${gemPacks.map((item,i)=>`
    <button data-pack="${i}">
      <i aria-hidden="true"></i>
      <span>${item.name}<strong>${shopReward(item)}</strong></span>
      <b>${item.price}</b>
    </button>`).join('')}</div>`;
}

function skinsPage() {
  return `<div class="shopList">
    ${Object.entries(costumes).map(([name,colors])=>{
      const owned=wardrobe.owned.includes(name);
      const label=wardrobe.equipped===name?'Remove':owned?'Equip':name==='Dawnstar'?'Starter pack':'$1.99';
      return `<button data-costume="${name}" style="--tint:${colors.plate}">
        ${miniature(name)}<strong>${name}</strong><span>${label}</span>
      </button>`;
    }).join('')}
    </div>`;
}

function shop(tab='Offers',notice='') {
  const day=rewardDay();
  openHall('Shop',`
    <div id="store">
      <div class="storeTabs" role="group" aria-label="Shop categories">
        ${shopTabs.map(name=>`<button data-tab="${name}" aria-pressed="${name===tab}">${name}</button>`).join('')}
      </div>
      <div class="storeNotice" role="status"></div>
      ${tab==='Offers'?offersPage(day):tab==='Gems'?gemsPage():skinsPage()}
    </div>`);
  const store=$('store');
  const status=store.querySelector('.storeNotice');
  status.textContent=notice||'Simulated purchases · No real charges';
  for (const button of store.querySelectorAll('[data-tab]')) {
    button.onclick=()=>shop(button.dataset.tab);
  }

  function grant(item,source) {
    if (!$('store') || $('store')!==store || $('hall').hidden) return;
    if (item.id) {
      if (rewardDay()!==day) return shop('Offers','Offers refreshed. Please choose again.');
      if (offerClaimed(item.id,day)) return;
      if (item.cost && meta.gems<item.cost) return shop('Offers','Not enough gems.');
      if (meta.shopDay!==day) {
        meta.shopDay=day;
        meta.shopClaims=[];
      }
      meta.shopClaims.push(item.id);
      meta.gems-=item.cost||0;
    }
    if (item===starterPack) {
      if (meta.starterPack) return;
      meta.starterPack=true;
      if (!wardrobe.owned.includes('Dawnstar')) wardrobe.owned.push('Dawnstar');
      saveWardrobe();
    }
    // Save the currency and claim flags in the same profile update.
    grantReward(item.coins||0,item.gems||0,source);
    shop(tab,item===starterPack?'Dawnstar unlocked · Equip in Skins':'Received '+shopReward(item));
  }
  function buy(item,source) {
    const reward=shopReward(item);
    if (item.kind==='free') return grant(item,source);
    if (item.kind==='ad') return simulatedAd('Collect '+reward+' from today’s shop.',()=>grant(item,source));
    if (item.cost && meta.gems<item.cost) {
      status.textContent='Need '+(item.cost-meta.gems)+' more gems for this exchange.';
      return;
    }
    const starter=item===starterPack?'Dawnstar skin + ':'';
    simulate({
      kind:item.kind||'purchase',title:item.name,
      description:item.cost?'Exchange '+item.cost+' gems for '+reward+'?':
        'Add '+starter+reward+' to this profile for a simulated '+item.price+'.',
      accept:item.cost?'Spend '+item.cost+' gems':'Simulate purchase',
      complete:()=>grant(item,source)
    });
  }

  if (tab==='Offers') {
    $('starterPack').onclick=e=>buy(starterPack,e.currentTarget);
    for (const item of offersFor(day)) {
      store.querySelector('[data-offer="'+item.id+'"]').onclick=e=>buy(item,e.currentTarget);
    }
    function tick() {
      if (rewardDay()!==day) {
        if (!$('simulation')) shop('Offers','Daily offers refreshed.');
        return;
      }
      const now=new Date(), midnight=new Date(now);
      midnight.setHours(24,0,0,0);
      const left=Math.ceil((midnight-now)/1000);
      $('shopClock').textContent=testMode && testTools.date ? day :
        'Refresh in '+[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
    }
    dailyTimer=setInterval(tick,1000);
    tick();
  }
  for (const card of store.querySelectorAll('[data-pack]')) {
    card.onclick=e=>buy(gemPacks[card.dataset.pack],card);
  }
  for (const card of store.querySelectorAll('[data-costume]')) {
    const name=card.dataset.costume;
    card.onclick=()=>{
      function equip() {
        wardrobe.equipped=wardrobe.equipped===name?'':name;
        saveWardrobe();
        updateMenu();
        shop('Skins',wardrobe.equipped?name+' equipped':'Skin removed');
      }
      if (wardrobe.owned.includes(name)) return equip();
      if (name==='Dawnstar') return shop('Offers');
      simulate({kind:'purchase',title:name,description:'Unlock and equip this skin for a simulated $1.99.',accept:'Simulate purchase',complete:()=>{
        if (wardrobe.owned.includes(name)) return;
        wardrobe.owned.push(name);
        equip();
      }});
    };
  }
}
$('shopNav').onclick=()=>shop();
