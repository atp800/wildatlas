import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDuckInput, keyHoldTimeout } from '../src/scripts/surf-input.ts';
import { advanceRide, createRide, crouching, move, pace } from '../src/scripts/surf-ride.ts';

test('a missed keyboard release recovers after the last repeat expires', () => {
  const input = createDuckInput();
  input.pressKey('ArrowDown', 0);
  input.repeatKey('ArrowDown', 500);
  assert.ok(input.isHeld(500 + keyHoldTimeout - 1));
  assert.ok(!input.isHeld(500 + keyHoldTimeout));
  input.repeatKey('ArrowDown', 500 + keyHoldTimeout + 1);
  assert.ok(!input.isHeld(500 + keyHoldTimeout + 1));
  input.pressKey('ArrowDown', 4000);
  assert.ok(input.isHeld(4000));
  input.releaseKey('ArrowDown');
  assert.ok(!input.isHeld(4000));
});

test('a genuine long keyboard hold remains active without retriggering boosts or slams', () => {
  const input = createDuckInput();
  const ride = createRide();
  ride.next = 1000;
  input.pressKey('KeyS', 0);
  move(ride, 'down');
  for (let frame = 1; frame <= 1200; frame++) {
    const now = frame * 1000 / 120;
    if (frame >= 60 && frame % 12 === 0) input.repeatKey('KeyS', now);
    ride.downHeld = input.isHeld(now);
    assert.ok(advanceRide(ride, 1 / 120, 448));
    assert.ok(crouching(ride));
  }
  assert.equal(pace(ride), 1);
  input.releaseKey('KeyS');
  ride.downHeld = input.isHeld(10001);
  assert.ok(!crouching(ride));
});

test('either crouch key or a held touch can be released independently', () => {
  const input = createDuckInput();
  input.pressKey('ArrowDown', 0);
  input.pressKey('KeyS', 0);
  input.pressPointer(3, 'touch');
  input.releaseKey('ArrowDown');
  assert.ok(input.isHeld(1));
  input.releasePointer(3);
  assert.ok(input.isHeld(1));
  input.releaseKey('KeyS');
  assert.ok(!input.isHeld(1));
});

test('stationary touches do not time out, but a completed touch gesture clears stale touches', () => {
  const input = createDuckInput();
  input.pressPointer(3, 'touch');
  input.pressPointer(4, 'touch');
  input.pressPointer(1, 'mouse');
  assert.ok(input.isHeld(10000));
  input.releaseTouches();
  assert.ok(input.isHeld(10000));
  input.releasePointer(1);
  assert.ok(!input.isHeld(10000));
});

test('clearing input on focus loss cannot be undone by old repeat events', () => {
  const input = createDuckInput();
  input.pressKey('KeyS', 0);
  input.pressPointer(1, 'pen');
  input.clear();
  input.repeatKey('KeyS', 400);
  assert.ok(!input.isHeld(400));
});

test('expired hold restores the standing pose and collision state', () => {
  const input = createDuckInput();
  const ride = createRide();
  ride.next = 1000;
  input.pressKey('ArrowDown', 0);
  move(ride, 'down');
  for (let frame = 1; frame <= 480; frame++) {
    ride.downHeld = input.isHeld(frame * 1000 / 120);
    assert.ok(advanceRide(ride, 1 / 120, 448));
  }
  assert.equal(ride.tuck, 0);
  assert.ok(!crouching(ride));
  assert.equal(pace(ride), 1);
  // A standing goat cannot pass under a low gull just because it previously ducked.
  ride.encounters.push({ kind: 'lowGull', eta: 0, cleared: false });
  assert.equal(advanceRide(ride, 1 / 120, 448), false);
});

test('short taps and slams retain their temporary duck but always stand up afterwards', () => {
  for (const slam of [false, true]) {
    const ride = createRide();
    ride.next = 1000;
    if (slam) {
      move(ride, 'jump');
      for (let i = 0; i < 24; i++) advanceRide(ride, 1 / 120, 448);
    }
    move(ride, 'down');
    ride.downHeld = false;
    for (let i = 0; i < 12; i++) advanceRide(ride, 1 / 120, 448);
    assert.ok(crouching(ride));
    for (let i = 0; i < 80; i++) advanceRide(ride, 1 / 120, 448);
    assert.ok(!crouching(ride));
  }
});
