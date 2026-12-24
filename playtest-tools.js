'use strict';

const testTools = (() => {
  const scenarios = {
    'Shield blocks a spike': {
      instructions: 'Dash right through the raised spike. Your shield should break and your hearts should stay full.',
      shield: 1, spikes: [{x: 2, y: 1, phase: 0}]
    },
    'Portal exit into mud': {
      instructions: 'Dash right into the portal. You should emerge on the lower row and stop on the mud one tile past the exit.',
      portals: [{x: 2, y: 1}, {x: 2, y: 4}], mud: ['3,4']
    },
    'Teleport warning and arrival': {
      instructions: 'Dash right to reveal the mage’s destination rune. Dash left to see the mage arrive at the rune.',
      floor: 3, es: [{x: 3, y: 4, type: 4}]
    },
    'Last move clears the floor': {
      instructions: 'Dash right with one move left. Killing the final enemy should open the victory screen and award gold and XP.',
      remaining: 1, es: [{x: 3, y: 1, type: 0}]
    },
    'Break a skeleton shield': {
      instructions: 'Dash right. You should stop beside the shielded skeleton and break its shield. Dash right again to pass through and defeat it.',
      es: [{x: 3, y: 1, type: 6}, {x: 5, y: 4, type: 0}]
    },
    'Spectre materializes': {
      instructions: 'Dash right, then left, through the faint spectre: each pass should show PHASED. Dash right a third time: all three pips glow and the dash defeats it.',
      es: [{x: 3, y: 1, type: 7}, {x: 5, y: 4, type: 0}]
    },
    'Gate and button': {
      instructions: 'Dash up, then right: the shut gate stops you. Dash left, then down onto the button to open the gate. Dash up, then right through the open gate to defeat the goblin.',
      es: [{x: 6, y: 0, type: 0}], gates: [{x: 4, y: 0}], buttons: [{x: 0, y: 5}]
    },
    'Titan blocks a dash': {
      instructions: 'Dash right: you should stop beside the Titan and its health bar should drop. Swipe right again without moving to hit it again.',
      es: [{x: 3, y: 0, type: 5}, {x: 5, y: 4, type: 0}]
    },
    'Crate one hit from breaking': {
      instructions: 'Dash right into the crate. It should break and award 50 score.',
      crates: [{x: 3, y: 1, hp: 1}]
    },
    'Lose the last heart': {
      instructions: 'Dash right through the raised spike. The expedition should end with a message about losing your hearts.',
      hp: 1, spikes: [{x: 2, y: 1, phase: 0}]
    },
    'Run out of moves': {
      instructions: 'Dash right with one move left. The expedition should end with a message about running out of moves.',
      remaining: 1
    },
    'Daily treasure across midnight': {
      instructions: 'Claim today’s treasure and verify that a second claim is disabled. Advance one day to claim again.',
      daily: true
    }
  };
  const placementTypes = [
    'Goblin', 'Skeleton', 'Slime', 'Bat', 'Warp mage', 'Shield skeleton', 'Spectre', 'Titan',
    'Raised spike', 'Lowered spike', 'Mud', 'Crate', 'Portal pair', 'Gate & button',
    'Heart', 'Extra moves', 'Gold', 'Shield', 'Remove object'
  ];
  let startingPoint, testDate = '', overlay = false;
  let speed = 1, stepping = false, placement = '', portalStart = null;

  function element(tag, content) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    return node;
  }

  function button(text, action) {
    const node = element('button', text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }

  function state() {
    return {
      floor, seed, runRewards, hearts: hp, shield, rerollsLeft, remainingMoves: limit - moves,
      blessings: build, profile: meta, testDate
    };
  }

  function checkpoint(name, instructions = '', dailyScenario = false) {
    startingPoint = structuredClone({
      name, instructions, dailyScenario, layout, state: state(), base
    });
    refreshToolbar();
  }

  function enterBoard() {
    inMenu = false;
    hasRun = true;
    $('menu').hidden = true;
    $('playScreen').hidden = false;
    closeModal();
  }

  function restore() {
    if (!startingPoint) return;
    const start = structuredClone(startingPoint);
    const before = start.state;
    runRewards = before.runRewards;
    floor = before.floor;
    seed = before.seed;
    hp = before.hearts;
    shield = before.shield;
    rerollsLeft = before.rerollsLeft;
    base = start.base;
    build = before.blessings;
    meta = before.profile;
    testDate = before.testDate;
    layout = start.layout;
    placement = '';
    portalStart = null;
    stepping = false;
    save();
    if (start.dailyScenario) {
      showMenu();
      showDaily();
      return;
    }
    enterBoard();
    load(false);
    for (const crate of layout.crates || []) {
      if (crate.hp) crates.get(key(crate.x, crate.y)).hp = crate.hp;
    }
    limit = before.remainingMoves;
    summon = 0;
    hud();
    refreshToolbar();
  }

  function startBoard(number, boardSeed, scenario) {
    runRewards = freshRunRewards();
    floor = number;
    seed = boardSeed;
    hp = scenario?.hp ?? maxHearts();
    shield = scenario?.shield ?? (meta.helmet ? 1 : 0);
    rerollsLeft = meta.amulet;
    build = {};
    base = 0;
    enterBoard();
    if (scenario) {
      layout = {
        w: 7, h: 6, start: {x: 0, y: 1}, theme: 0, blocks: new Set(),
        es: scenario.es || [{x: 5, y: 4, type: 0}],
        items: scenario.items || [], spikes: scenario.spikes || [],
        portals: scenario.portals || null, mud: new Set(scenario.mud),
        crates: scenario.crates || [], gates: scenario.gates, buttons: scenario.buttons
      };
      solvable(layout);
    } else {
      layout = generate(seed);
    }
    load(false);
    for (const crate of layout.crates || []) {
      if (crate.hp) crates.get(key(crate.x, crate.y)).hp = crate.hp;
    }
    // load(false) skips encounter setup, so give Titans their real health and moves here.
    for (const e of enemies) if (isTitan(e)) {e.hp = e.maxHp = titanHp(); limit += 2 * e.hp;}
    limit = scenario?.remaining ?? limit;
    summon = 0;
    hud();
  }

  function localDate() {
    return new Date().toLocaleDateString('en-CA');
  }

  function showDaily() {
    daily();
    $('hall').append(
      button('Advance one day', () => {
        const next = new Date((testDate || localDate()) + 'T12:00:00Z');
        next.setUTCDate(next.getUTCDate() + 1);
        testDate = next.toISOString().slice(0, 10);
        showDaily();
      }),
      button('Playtest Tools', open)
    );
    $('dailyReset').textContent = 'Test date ' + (testDate || localDate()) + '. ' +
      (startingPoint?.dailyScenario ? scenarios['Daily treasure across midnight'].instructions : 'One reward per calendar day.');
  }

  function startScenario(name) {
    const scenario = structuredClone(scenarios[name]);
    placement = '';
    portalStart = null;
    if (scenario.daily) {
      meta = freshProfile();
      testDate = localDate();
      save();
      showMenu();
      checkpoint(name, scenario.instructions, true);
      showDaily();
      return;
    }
    startBoard(scenario.floor || 1, 42, scenario);
    checkpoint(name, scenario.instructions);
  }

  function openSandbox() {
    const url = new URL(location.href);
    url.searchParams.set('playtest', '1');
    const dialog = element('dialog');
    dialog.id = 'playtest-workspace';
    dialog.setAttribute('aria-label', 'Playtest Tools');
    const header = element('header');
    const close = button('Return to regular game', () => dialog.close());
    close.autofocus = true;
    header.append(element('strong', 'Playtest mode'), close);
    const game = element('iframe');
    game.title = 'Dungeon Dash playtest';
    game.src = url.href;
    game.allow = 'fullscreen; autoplay';
    dialog.append(header, game);
    dialog.addEventListener('close', () => dialog.remove(), {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  function open() {
    if (anim || victoryDelay || won) return;
    debugActive = true;
    toolbar.hidden = false;
    refreshToolbar();
    const title = $('modalTitle').textContent;
    const outcomeOpen = !$('panel').hidden && title === 'Expedition ended';
    const previousOutcome = outcomeOpen && {
      title,
      text: $('modalText').textContent,
      kind: $('modal').dataset.kind,
      choices: [...$('choices').childNodes]
    };
    modal('Playtest Tools', testMode ? 'Changes stay in your test profile.' :
      'Currency and upgrades save immediately.', []);
    $('modal').dataset.kind = 'playtest';
    const badge = element('span', testMode ? 'Sandbox' : 'Regular profile');
    badge.className = testMode ? 'toolBadge sandbox' : 'toolBadge';
    $('modalText').prepend(badge);
    const content = $('choices');
    const status = element('p');
    status.setAttribute('role', 'status');
    const canEdit = !inMenu && !won && !failed;

    const sections = element('div');
    sections.className = 'toolSections';
    content.append(sections);
    function group(title, path) {
      const details = element('details');
      const summary = element('summary', title);
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS(icon.namespaceURI, 'path');
      line.setAttribute('d', path);
      icon.append(line);
      summary.prepend(icon);
      details.append(summary);
      const body = element('div');
      details.append(body);
      sections.append(details);
      return body;
    }

    function field(parent, label, kind, value, options) {
      const wrapper = element('label', label);
      const input = element(kind === 'select' ? 'select' : 'input');
      if (kind === 'select') {
        for (const option of options) input.append(element('option', option));
        input.value = value;
      } else {
        input.type = kind;
        if (kind === 'checkbox') input.checked = value;
        else input.value = value;
      }
      wrapper.append(input);
      parent.append(wrapper);
      return input;
    }

    function liveNumber(parent, label, value, min, max, apply, permanent = false) {
      const input = field(parent, label, 'number', value);
      input.min = min;
      input.max = max;
      input.required = true;
      input.oninput = () => {
        if (!input.validity.valid) {
          input.setAttribute('aria-invalid', 'true');
          status.textContent = 'Enter a whole number from ' + min + ' to ' + max + ' for ' + label + '.';
          return;
        }
        input.removeAttribute('aria-invalid');
        const next = input.valueAsNumber;
        apply(next);
        if (permanent) save();
        hud();
        status.textContent = label + ' updated.';
      };
      return input;
    }

    function setNumber(input, value) {
      input.value = value;
      input.oninput();
    }

    if (testMode) {
      const boards = group('Scenarios & floors', 'M4 21V4l5-2 7 3 5-2v13l-5 2-7-3-5 2');
      boards.parentElement.open = !canEdit;
      const names = Object.keys(scenarios);
      const scenario = field(boards, 'Scenario', 'select', names[0], names);
      const instructions = element('p', scenarios[scenario.value].instructions);
      scenario.onchange = () => { instructions.textContent = scenarios[scenario.value].instructions; };
      boards.append(instructions, button('Load scenario', () => startScenario(scenario.value)));
      if (startingPoint) boards.append(button('Restart ' + startingPoint.name, restore));
      const floorInput = field(boards, 'Floor (1–9999)', 'number', floor);
      const seedInput = field(boards, 'Board seed (blank for random)', 'number', hasRun ? seed : '');
      boards.append(button('Load generated floor', () => {
        const target = Number(floorInput.value);
        const newSeed = seedInput.value === '' ? Math.floor(Math.random() * 2 ** 32) : Number(seedInput.value);
        if (!Number.isInteger(target) || target < 1 || target > 9999 ||
            !Number.isInteger(newSeed) || newSeed < 0 || newSeed >= 2 ** 32) {
          status.textContent = 'Enter a floor from 1 to 9999 and a seed from 0 to 4294967295.';
          return;
        }
        placement = '';
        portalStart = null;
        startBoard(target, newSeed);
        checkpoint('Generated floor');
      }));
    }

    let blade;
    if (canEdit) {
      const player = group('Player stats', 'M12 21 3 12C-2 5 7 0 12 6C17 0 26 5 21 12Z');
      player.parentElement.open = true;
      const hearts = liveNumber(player, 'Hearts', hp, 1, maxHearts(), value => { hp = value; });
      const remaining = liveNumber(player, 'Moves left', limit - moves, 1, 9999, value => { limit = moves + value; });
      const shieldInput = liveNumber(player, 'Shields', shield, 0, maxShields, value => { shield = value; });
      blade = liveNumber(player, 'Base blade damage per hit (saved)', 1 + meta.power, 1, 4,
        value => { meta.power = value - 1; }, true);
      const perks = group('Blessings', 'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z');
      perks.append(element('p', 'Only affects this run. Set a blessing to 0 to turn it off.'));
      const blessingLabels = {
        blade: 'Extra blade damage per hit',
        blast: 'Damage to adjacent enemies on a kill',
        fortune: 'Bonus gold per floor cleared (+5 per point)',
        combo: 'Bonus score per kill (+50 per point before combos)'
      };
      for (const [id, label] of Object.entries(blessingLabels)) {
        liveNumber(perks, label, rank(id), 0, 10, value => {
          if (value) build[id] = value;
          else delete build[id];
        });
      }
      const outcomes = group('Run shortcuts', 'M4 3 14 12 4 21ZM19 3V21');
      outcomes.className = 'toolGrid';
      outcomes.append(
        button('One heart left', () => setNumber(hearts, 1)),
        button('One move left', () => setNumber(remaining, 1)),
        button('Max shields', () => setNumber(shieldInput, maxShields)),
        button('Clear floor', () => {
          for (const enemy of [...enemies]) {
            if (enemies.includes(enemy)) damage(enemy, enemy.hp);
          }
          clearFloor();
        }),
        button('End run by damage', () => {
          while (hp) hurt(p.x, p.y);
          hud();
          endRun('You lost all hearts.');
        }),
        button('End run by move limit', () => {
          moves = limit;
          hud();
          endRun('You ran out of moves.');
        })
      );

      const board = group('Board & dash speed', 'M3 3H21V21H3ZM3 12H21M12 3V21');
      const overlayInput = field(board, 'Show dash destinations', 'checkbox', overlay);
      overlayInput.onchange = () => { overlay = overlayInput.checked; };
      const speeds = {'Normal': 1, 'Quarter speed': .25, 'Step by step': 0};
      const speedInput = field(board, 'Dash speed', 'select',
        Object.keys(speeds).find(name => speeds[name] === speed), Object.keys(speeds));
      speedInput.onchange = () => { speed = speeds[speedInput.value]; refreshToolbar(); };
      const object = field(board, 'Place on a free tile', 'select', placementTypes[0], placementTypes);
      board.append(button('Choose tile on board', () => {
        placement = object.value;
        portalStart = null;
        refreshToolbar();
        closeModal();
      }));
      board.append(button('Flip gate', () => {
        if (!layout.gates?.length) {
          status.textContent = 'This floor has no gate. Place a gate and button first.';
          return;
        }
        gatesOpen = !gatesOpen;
        hud();
        status.textContent = gatesOpen ? 'Gate open.' : 'Gate shut.';
      }));
    }

    const profile = group(testMode ? 'Profile, currency & date' : 'Currency', 'M3 6H21V20H3ZM3 6 17 2V6M21 10H14V16H21');
    profile.parentElement.open = !testMode && !canEdit;
    const profiles = {
      'Fresh player': {},
      'One kill from quest reward': {kills: 24},
      'Maxed forge': {power: 3, armor: 3, boots: 3, ring: 3, amulet: 3, helmet: 1, coins: 1000},
      'One gold short of a hero': {coins: 59},
      'Hero purchase with gems': {gems: 10}
    };
    const preset = testMode && field(profile, 'Profile preset', 'select', Object.keys(profiles)[0], Object.keys(profiles));
    function currency(label, key, amounts) {
      const input = liveNumber(profile, label, meta[key], 0, Number.MAX_SAFE_INTEGER,
        value => { meta[key] = value; }, true);
      const row = element('div');
      row.className = 'toolAmounts';
      for (const amount of amounts) {
        const add = button('+' + amount, () =>
          setNumber(input, Math.min(Number.MAX_SAFE_INTEGER, meta[key] + amount)));
        add.setAttribute('aria-label', 'Add ' + amount + ' ' + label);
        row.append(add);
      }
      // Leave room for normal rewards above the quick-fill amount.
      const max = button('Max', () => setNumber(input, Math.max(meta[key], 999999)));
      max.title = 'Fill ' + label + ' to 999,999';
      max.setAttribute('aria-label', max.title);
      row.append(max);
      profile.append(row);
      return input;
    }
    const gold = currency('Gold', 'coins', [100, 1000]);
    const gems = currency('Gems', 'gems', [10, 100]);
    const date = testMode && field(profile, 'Test date (blank uses today)', 'date', testDate);
    if (testMode) {
      date.onchange = () => {
        testDate = date.value;
        status.textContent = 'Test date updated.';
      };
      profile.append(button('Load test profile', () => {
        meta = Object.assign(freshProfile(), profiles[preset.value]);
        save();
        hud();
        gold.value = meta.coins;
        gems.value = meta.gems;
        gold.removeAttribute('aria-invalid');
        gems.removeAttribute('aria-invalid');
        if (blade) {
          blade.value = 1 + meta.power;
          blade.removeAttribute('aria-invalid');
        }
        status.textContent = 'Loaded ' + preset.value + '.';
      }));
    }
    const links = group('Quick links', 'M4 4H10V10H4ZM14 4H20V10H14ZM4 14H10V20H4ZM14 14H20V20H14Z');
    links.className = 'toolGrid';
    links.append(
      button('Daily treasure', testMode ? showDaily : daily),
      button('Quest board', quests),
      button('Hero gallery', heroes),
      button('Forge', forge)
    );

    if (!canEdit) {
      for (const name of ['Player stats', 'Blessings', 'Run shortcuts', 'Board & dash speed']) {
        const locked = button(name, null);
        locked.disabled = true;
        locked.className = 'toolLocked';
        sections.append(locked);
      }
      sections.append(element('p', 'Start or resume a run to unlock these tools.'));
    }
    if (!testMode) sections.append(button('Open sandbox', openSandbox));
    const danger = group('Danger zone', 'M12 3 22 21H2ZM12 10V14M12 17V17.5');
    danger.parentElement.className = 'toolDanger';
    const reset = button('Reset game', () => confirmGameReset(hideHall));
    reset.className = 'toolReset';
    danger.append(element('p', testMode ? 'Erase your sandbox save.' : 'Erase your regular save on this device.'), reset);
    function leaveTools() {
      if (!previousOutcome) {
        closeModal();
        return;
      }
      $('modalTitle').textContent = previousOutcome.title;
      $('modalText').textContent = previousOutcome.text;
      $('modal').dataset.kind = previousOutcome.kind;
      $('choices').replaceChildren(...previousOutcome.choices);
    }
    const close = button('×', leaveTools);
    close.setAttribute('aria-label', 'Close playtest tools');
    $('modalTitle').append(close);
    content.append(status, button(previousOutcome ? 'Back to expedition result' : inMenu ? 'Back to main menu' : 'Back to game', leaveTools));
  }

  function placeAt(event) {
    if (!placement) return false;
    if (anim || won || failed || !$('panel').hidden) return true;
    const rect = c.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) * c.width / rect.width - ox) / S);
    const y = Math.floor(((event.clientY - rect.top) * c.height / rect.height - oy) / S);
    const atTile = target => target.x === x && target.y === y;
    const tile = key(x, y);
    const point = {x, y};
    const enemy = enemies.find(atTile) || titanAt(x, y);

    if (x < 0 || y < 0 || x >= W || y >= H || layout.blocks.has(tile) || atTile(p)) {
      refreshToolbar('Choose a tile inside the board away from walls and the hero.');
      return true;
    }
    if (placement === 'Remove object') {
      if (enemy && enemies.length === 1) {
        refreshToolbar('Keep at least one enemy on the board to test a floor clear.');
        return true;
      }
      if (enemy) {
        enemies.splice(enemies.indexOf(enemy), 1);
        initial--;
      }
      items = items.filter(item => !atTile(item));
      layout.spikes = layout.spikes.filter(spike => !atTile(spike));
      layout.mud.delete(tile);
      crates.delete(tile);
      if (layout.portals?.some(atTile)) layout.portals = null;
      // A gate is useless without its button, so removing either removes the pair.
      if (layout.gates?.some(atTile) || layout.buttons?.some(atTile)) {
        delete layout.gates;
        delete layout.buttons;
        gatesOpen = false;
      }
    } else if (enemy || items.some(atTile) || layout.spikes.some(atTile) ||
               layout.mud.has(tile) || crates.has(tile) || layout.portals?.some(atTile) ||
               layout.gates?.some(atTile) || layout.buttons?.some(atTile)) {
      refreshToolbar('That tile is occupied. Choose another tile or remove its object first.');
      return true;
    } else if (placement === 'Titan') {
      // The tapped tile is the Titan's top-left corner; all four tiles must be free.
      const body = enemyCells({type: TITAN, x, y}).map(k => k.split(',').map(Number));
      const clear = body.every(([bx, by]) => bx < W && by < H && !layout.blocks.has(key(bx, by)) &&
        !(bx === p.x && by === p.y) && !enemies.some(e => enemyCells(e).includes(key(bx, by))) &&
        !items.some(o => o.x === bx && o.y === by) && !layout.spikes.some(o => o.x === bx && o.y === by) &&
        !layout.mud.has(key(bx, by)) && !crates.has(key(bx, by)) &&
        ![...(layout.portals || []), ...(layout.gates || []), ...(layout.buttons || [])].some(o => o.x === bx && o.y === by));
      if (!clear) {
        refreshToolbar('A Titan needs a free 2×2 square. Tap the top-left tile of an empty square.');
        return true;
      }
      const hpNow = titanHp();
      enemies.push({x, y, type: TITAN, hp: hpNow, maxHp: hpNow, charge: 0});
      initial++;
      limit += 2 * hpNow;
    } else if (placement === 'Portal pair') {
      if (!portalStart || atTile(portalStart)) {
        portalStart = point;
        refreshToolbar('Choose a different free tile for the portal exit.');
        return true;
      }
      layout.portals = [portalStart, point];
    } else if (placement === 'Gate & button') {
      // Two taps, like portals: the gate first, then its button.
      if (!portalStart || atTile(portalStart)) {
        portalStart = point;
        refreshToolbar('Gate goes here. Now choose a different free tile for its button.');
        return true;
      }
      // Floors have one gate and one button, so a new pair replaces the old one.
      layout.gates = [portalStart];
      layout.buttons = [point];
      gatesOpen = false;
    } else if (placementTypes.indexOf(placement) < 7) {
      // Titans (type 5) have their own branch above, so the two newer monsters skip that number.
      const index = placementTypes.indexOf(placement), type = index < 5 ? index : index + 1;
      const maxHp = 1 + Number(floor >= 2 && type === 1) +
        2 * Number(floor >= 6 && type === 2) + Number(floor >= 6 && type === 4);
      enemies.push({...point, type, hp: maxHp, maxHp, charge: 0, guard: type === 6});
      initial++;
    } else if (placement.endsWith('spike')) {
      const up = placement === 'Raised spike';
      layout.spikes.push({...point, phase: ((up ? 3 : 4) - moves % 3) % 3});
    } else if (placement === 'Mud') {
      layout.mud.add(tile);
    } else if (placement === 'Crate') {
      crates.set(tile, {...point, hp: 3, wob: 0});
    } else {
      items.push({...point, type: placement === 'Extra moves' ? 'time' : placement.toLowerCase()});
    }
    placement = '';
    portalStart = null;
    layout.crateKeys = new Set(crates.keys());
    solvable(layout);
    warn();
    hud();
    refreshToolbar();
    return true;
  }

  function frameDelta(dt) {
    if (speed) return dt * speed;
    if (!anim) return dt;
    if (!stepping) return 0;
    stepping = false;
    return duration() - anim.t;
  }

  function drawOverlay() {
    if (!overlay || anim || won || failed) return;
    const colors = ['#a1eeff', '#fadb90', '#e2adff', '#a6f2ba'];
    dirs.forEach(([dx, dy], index) => {
      const path = slide(dashBoard(), p.x, p.y, dx, dy);
      if (!path.length) return;
      const end = path.at(-1);
      const [x, y] = center(end.x, end.y);
      g.save();
      g.strokeStyle = colors[index];
      g.lineWidth = 3;
      g.strokeRect(x - S * .28, y - S * .28, S * .56, S * .56);
      g.restore();
    });
  }

  let toolbar, toolbarText, step, restart, cancelPlacement;
  function refreshToolbar(message) {
    if (!toolbar) return;
    toolbarText.textContent = message || (placement ? 'Tap a tile to place: ' + placement :
      testMode ? [startingPoint?.name, startingPoint?.instructions, 'Seed ' + seed].filter(Boolean).join(' · ') :
        'Editing your regular game');
    cancelPlacement.hidden = !placement;
    step.hidden = speed !== 0;
    restart.hidden = !startingPoint || startingPoint.dailyScenario;
  }

  toolbar = element('div');
  toolbar.id = 'playtest-toolbar';
  toolbar.hidden = !testMode;
  toolbarText = element('p');
  toolbarText.setAttribute('aria-live', 'polite');
  step = button('Step dash', () => {
    if (anim) stepping = true;
    else refreshToolbar('Start a dash with a swipe or direction key, then press Step dash.');
  });
  restart = button('Restart scenario', restore);
  cancelPlacement = button('Cancel placement', () => {
    placement = '';
    portalStart = null;
    refreshToolbar();
  });
  toolbar.append(toolbarText, button('Playtest Tools', open), restart, step, cancelPlacement);
  $('playScreen').querySelector('.arena').before(toolbar);
  if (testMode) $('menu').querySelector('.actionDeck').prepend(element('p', 'Playtest mode · Separate test profile'));
  return {
    open, checkpoint, frameDelta, drawOverlay, placeAt, showDaily,
    isPlacing: () => Boolean(placement),
    resetBoardTools() {
      placement = '';
      portalStart = null;
      stepping = false;
    },
    get date() { return testDate; }
  };
})();
