import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceRide, approachSpeed, createRide, move, crouching, cue, pace, noseOffset, noseWalkPoints, points, metres, speed, wave, type Encounter } from '../src/scripts/surf-ride.ts';

const dt = 1 / 120;
function encounter(kind: Encounter['kind']) {
  const run = createRide();
  run.next = 10;
  run.encounters.push({ kind, eta: .44, cleared: false });
  return run;
}

test('surface obstacles cause wipeouts but dolphins are safe to pass', () => {
  for (const kind of ['shark', 'rock', 'barrel', 'dolphin'] as const) {
    const run = encounter(kind);
    let alive = true;
    for (let i = 0; i < 120 && alive; i++) alive = advanceRide(run, dt, 448);
    assert.equal(alive, kind === 'dolphin', kind);
    assert.equal(run.bonus, 0);
  }
});

test('speed and wave increase on desktop and mobile without a ceiling', () => {
  const run = createRide();
  let last = 0, lastMobile = 0, lastWave = 0;
  for (const seconds of [0, 12, 55, 90, 180, 600, 3600, 86400]) {
    run.time = seconds;
    assert.ok(speed(run) > last);
    assert.ok(approachSpeed(run, 210) > lastMobile);
    assert.ok(wave(run) > lastWave);
    last = speed(run);
    lastMobile = approachSpeed(run, 210);
    lastWave = wave(run);
  }
});


function advance(run: ReturnType<typeof createRide>, frames: number, width = 448) {
  for (let i = 0; i < frames; i++) if (!advanceRide(run, dt, width)) return false;
  return true;
}

test('boost expires while crouching and the base acceleration continues', () => {
  const r = createRide(), base = createRide();
  move(r, 'down');
  advance(r, 60);
  advance(base, 60);
  assert.ok(crouching(r) && r.distance > base.distance);
  assert.ok(r.encounters[0].eta < base.encounters[0].eta);
  assert.equal(speed(r), speed(base));
  advance(r, 120);
  assert.equal(pace(r), 1);
  assert.ok(crouching(r));
  r.downHeld = false;
  assert.ok(!crouching(r));
});

test('a second jump adds lift, a side spin combines with it and landing banks the cork', () => {
  for (const kind of ['rock', 'dolphin'] as const) {
    const r = encounter(kind);
    move(r, 'jump');
    advance(r, 12);
    move(r, 'jump');
    move(r, 'spin');
    assert.ok(advance(r, 40));
    assert.ok(r.height > 70 && r.rotation > .9 && r.yaw > .8);
    assert.equal(r.bonus, 0);
    assert.ok(advance(r, 60));
    assert.equal(r.bonus, kind === 'dolphin' ? 275 : 175);
    assert.equal(r.height, 0);
  }
});

test('slam cuts unfinished tricks and empty jumps never earn points', () => {
  const r = createRide();
  move(r, 'jump');
  advance(r, 15);
  move(r, 'jump');
  move(r, 'spin');
  advance(r, 8);
  move(r, 'down');
  advance(r, 14);
  assert.ok(crouching(r));
  assert.equal(r.height + r.rotation + r.yaw + r.bonus, 0);
});

test('airborne Right flips the board, chains with a cork and leaves jumping unlocked', () => {
  for (const cork of [false, true]) {
    const r = encounter('rock');
    move(r, 'jump');
    advance(r, 14);
    if (cork) {
      move(r, 'jump');
      move(r, 'spin');
    }
    move(r, 'walk');
    assert.ok(advance(r, 22));
    assert.ok(r.kicking && r.kickflip > .45 && r.kickflip < .55);
    move(r, 'walk');
    assert.ok(advance(r, 30));
    assert.equal(r.kickflip, 1);
    assert.equal(r.bonus, 0);
    assert.ok(advance(r, 44));
    assert.equal(r.bonus, cork ? 325 : 100);
    assert.equal(r.walk, 0);
    move(r, 'jump');
    assert.ok(r.airTime);
  }
});

test('late and interrupted kickflips never queue a walk or pay trick points', () => {
  for (const late of [false, true]) {
    const r = encounter('rock');
    move(r, 'jump');
    assert.ok(advance(r, late ? 90 : 60));
    move(r, 'walk');
    if (!late) {
      assert.ok(advance(r, 22));
      move(r, 'down');
    }
    assert.ok(advance(r, 40));
    assert.equal(r.bonus, late ? 0 : 50);
    assert.equal(r.walk, 0);
    assert.equal(r.kickflip, 0);
  }
});

test('surface walk queues after a spin, blocks take-off and banks once back at centre', () => {
  const r = encounter('rock');
  move(r, 'jump');
  move(r, 'spin');
  assert.ok(advance(r, 108));
  assert.equal(r.bonus, 65);
  move(r, 'spin');
  move(r, 'walk');
  assert.ok(advance(r, 48));
  assert.ok(r.walk > 0);
  advance(r, 72);
  assert.ok(noseOffset(r) > 14);
  move(r, 'jump');
  assert.equal(r.airTime, 0);
  advance(r, 80);
  assert.equal(r.walk, 0);
  assert.equal(r.bonus, 65 + noseWalkPoints * 2);
  move(r, 'walk');
  advance(r, 160);
  assert.equal(r.bonus, 65 + noseWalkPoints * 2);
});

function aerial(r: ReturnType<typeof createRide>, tricks: ('flip' | 'spin' | 'kick')[], kind: Encounter['kind'] = 'rock') {
  r.encounters.push({ kind, eta: .44, cleared: false });
  move(r, 'jump');
  if (tricks.includes('flip')) move(r, 'jump');
  if (tricks.includes('spin')) move(r, 'spin');
  if (tricks.includes('kick')) move(r, 'walk');
  assert.ok(advance(r, 108));
}

test('alternating tricks build the mix multiplier to five, repeats earn nothing and reset it', () => {
  const r = createRide();
  r.next = 1000;
  let expected = 0;
  for (let i = 0; i < 8; i++) {
    const spin = i % 2 === 1;
    aerial(r, [spin ? 'spin' : 'flip']);
    expected += (spin ? 65 : 75) * Math.min(5, i + 1);
    assert.equal(r.bonus, expected);
    assert.equal(r.chain, Math.min(5, i + 1));
  }
  aerial(r, ['spin']);
  assert.equal(r.bonus, expected);
  assert.equal(r.chain, 0);
  assert.equal(r.message, 'REPEAT +0');
  aerial(r, ['flip']);
  assert.equal(r.bonus, expected + 75);
  assert.equal(r.chain, 1);
});

test('aerial combos only pay for new ingredients, even if their label changes', () => {
  const r = createRide();
  r.next = 1000;
  aerial(r, ['flip']);
  aerial(r, ['flip', 'spin']);
  assert.equal(r.bonus, 75 + 65 * 2);
  aerial(r, ['flip', 'spin', 'kick']);
  assert.equal(r.bonus, 75 + 65 * 2 + 100 * 3);
  aerial(r, ['kick', 'spin']);
  assert.equal(r.bonus, 505);
  assert.equal(r.chain, 0);
});

test('ordinary jumps, missed dolphins and duck bonuses do not change the trick streak', () => {
  const r = createRide();
  r.next = 1000;
  aerial(r, ['flip']);
  aerial(r, ['spin']);
  assert.equal(r.chain, 2);
  aerial(r, []);
  r.encounters.push({ kind: 'dolphin', eta: .44, cleared: false });
  assert.ok(advance(r, 108));
  r.encounters.push({ kind: 'lowGull', eta: .44, cleared: false });
  move(r, 'down');
  assert.ok(advance(r, 108));
  r.downHeld = false;
  assert.equal(r.chain, 2);
  assert.equal(r.bonus, 75 + 130 + 40);
  // Same spin receives nothing even after multiple ordinary obstacle clears.
  aerial(r, ['spin']);
  assert.equal(r.bonus, 245);
  assert.equal(r.chain, 0);
});

test('matching dolphin leaps always earns its independent bonus, not repeat trick points', () => {
  const r = createRide();
  r.next = 1000;
  aerial(r, ['flip'], 'dolphin');
  assert.equal(r.bonus, 175);
  aerial(r, ['flip'], 'dolphin');
  assert.equal(r.bonus, 275);
  assert.equal(r.chain, 0);
});

test('nose walks are worth more than a full aerial combo, but must be mixed with other tricks', () => {
  const r = createRide();
  r.next = 1000;
  function walk() {
    r.encounters.push({ kind: 'gull', eta: .6, cleared: false });
    move(r, 'walk');
    assert.ok(advance(r, 155));
  }
  walk();
  assert.equal(r.bonus, noseWalkPoints);
  assert.ok(noseWalkPoints > 325);
  walk();
  assert.equal(r.bonus, noseWalkPoints);
  assert.equal(r.chain, 0);
  aerial(r, ['kick']);
  walk();
  assert.equal(r.bonus, noseWalkPoints * 3 + 100);
  assert.equal(r.chain, 2);
  aerial(r, ['flip']);
  walk();
  assert.equal(r.chain, 4);
  assert.equal(r.bonus, noseWalkPoints * 7 + 100 + 75 * 3);
});

test('high gulls punish jumping, low gulls require a duck or a jump', () => {
  assert.ok(advance(encounter('gull'), 110));
  const high = encounter('gull');
  move(high, 'jump');
  assert.equal(advance(high, 110), false);
  assert.equal(advance(encounter('lowGull'), 110), false);
  const low = encounter('lowGull');
  move(low, 'down');
  assert.ok(advance(low, 110));
});

test('generated shark and flock allow a delayed slam, including during a boost', () => {
  for (const width of [200, 280, 448]) {
    for (const time of [24, 80, 600, 3600]) {
      for (const boosting of [false, true]) {
        const r = createRide();
        r.time = time;
        r.count = 15;
        r.next = .44;
        if (boosting) {
          move(r, 'down');
          r.downHeld = false;
        }
        move(r, 'jump');
        assert.ok(advance(r, 1, width));
        assert.equal(cue(r), 'JUMP + SLAM');
        let steps = 0;
        while (cue(r) !== 'SLAM' && steps++ < 100) assert.ok(advance(r, 1, width));
        assert.equal(cue(r), 'SLAM');
        // Allow 175ms to react after the switch from JUMP + SLAM to SLAM.
        assert.ok(advance(r, 21, width));
        move(r, 'down');
        r.downHeld = false;
        assert.ok(advance(r, 84, width), 'failed gap at ' + width + ', ' + time);
        assert.ok(r.encounters[1].cleared && r.bonus >= 200);
      }
    }
  }
});

test('a normal centred jump without the slam hits the following flock', () => {
  const r = createRide();
  r.count = 15;
  r.next = .44;
  r.time = 300;
  move(r, 'jump');
  r.downHeld = true;
  assert.equal(advance(r, 120), false);
});

test('twenty-minute rides clear every scheduled pattern on mobile and desktop', () => {
  for (const width of [210, 280, 448]) {
    const r = createRide();
    let seed = 12;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 120 * 1200; i++) {
      const next = r.encounters.find(item => !item.cleared);
      if (next && next.eta < .44 && next.eta > 0) {
        if (next.kind === 'lowGull' || next.kind === 'flock') {
          if (!r.downHeld) move(r, 'down');
        } else if (next.kind !== 'gull' && !r.airTime) move(r, 'jump');
      }
      if (r.downHeld && (!next || next.eta > .6)) r.downHeld = false;
      assert.ok(advanceRide(r, dt, width, random), 'collision at ' + r.time + 's, width ' + width + ' ' + JSON.stringify(next));
    }
    assert.ok(wave(r) >= 100);
  }
});
