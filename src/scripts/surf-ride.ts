export type Encounter = {
  kind: 'rock' | 'barrel' | 'shark' | 'dolphin' | 'gull' | 'lowGull' | 'flock';
  eta: number;
  cleared: boolean;
  beforeFlock?: boolean;
};

export type Move = 'jump' | 'down' | 'spin' | 'walk';
type Trick = 'backflip' | 'spin' | 'kickflip' | 'slam' | 'nose';
export const noseWalkPoints = 500;

export function createRide() {
  return {
    time: 0, course: 0, distance: 0, height: 0, airTime: 0, velocity: 0,
    encounters: [] as Encounter[], next: 1.95, count: 0,
    downHeld: false, tuck: 0, boost: 0, cooldown: 0,
    backflip: false, rotation: 0, yaw: 0, spinning: false, spun: false,
    kickflip: 0, kicking: false,
    slamFrom: 0, walk: 0, walkQueued: false, passed: 0, lastWalk: -1,
    chain: 0, lastTricks: [] as Trick[], bonus: 0, cleared: false, synced: false,
    message: '', messageTime: 0, spray: 0,
  };
}
export type Ride = ReturnType<typeof createRide>;

const flight = .88;
const flipDuration = .34;
const spinDuration = .39;
const kickDuration = .36;
const slamDuration = .09;
export const walkDuration = 1.24;
export const crouching = (r: Ride) => !r.airTime && (r.downHeld || r.tuck > 0);
export const noseOffset = (r: Ride) => 15 * Math.sin(Math.PI * r.walk / walkDuration);
export const pace = (r: Ride) => 1 + .22 * Math.min(1, r.boost / .25);
export const wave = (ride: Ride) => 1 + Math.floor(ride.time / 12);
export const metres = (ride: Ride) => Math.floor(ride.distance / 10);
export const points = (ride: Ride) => metres(ride) + ride.bonus;
// Unbounded, with a smooth transition from the initial ramp to slower acceleration.
export const speed = (ride: Ride) => 125 + 2.35 * (ride.time <= 55
  ? ride.time : 55 + 55 * Math.log1p((ride.time - 55) / 55));

// Scale the acceleration for smaller screens, without imposing a speed ceiling.
export function approachSpeed(ride: Ride, width: number) {
  return 125 + (speed(ride) - 125) * Math.min(1, width / 448);
}

export function leap(kind: Encounter['kind'], eta: number) {
  if (kind === 'dolphin') return Math.max(0, 60 * (1 - (eta / .64) ** 2));
  if (kind === 'shark') return Math.max(0, 18 * (1 - (eta / .46) ** 2));
  return 0;
}

function announce(ride: Ride, message: string) {
  ride.message = message;
  ride.messageTime = .86;
}


function startWalk(r: Ride) {
  r.walkQueued = false;
  r.walk = walkDuration;
}

export function move(r: Ride, action: Move) {
  if (action === 'down') {
    r.downHeld = true;
    if (r.airTime) {
      if (!r.slamFrom) {
        r.slamFrom = Math.max(.01, r.height);
        r.airTime = Math.min(slamDuration, r.airTime);
        // Cut short unfinished rotations. Only completed tricks pay out.
        r.spinning = false;
        if (r.kicking) r.kickflip = 0;
        r.kicking = false;
        r.yaw = 0;
        if (r.rotation < 1) r.backflip = false;
        r.rotation = 0;
      }
    } else {
      r.tuck = .36;
      if (!r.cooldown) {
        r.boost = 1.15;
        r.cooldown = 2;
      }
    }
    return;
  }
  if (r.walk || r.slamFrom) return;
  if (action === 'walk') {
    if (r.airTime) {
      if (r.kicking || r.kickflip === 1) return;
      if (r.airTime < kickDuration) announce(r, 'TOO LATE');
      else r.kicking = true;
    } else if (r.spinning) r.walkQueued = true;
    else startWalk(r);
  } else if (action === 'spin') {
    if (r.spinning || r.spun || (r.airTime && r.airTime < spinDuration)) return;
    r.yaw = 0;
    r.spinning = true;
  } else if (!r.airTime) {
    r.airTime = flight;
    r.tuck = 0;
    r.velocity = 4 * 56 / flight;
  } else if (!r.backflip && flight - r.airTime <= .32) {
    r.backflip = true;
  }
}

function awardTricks(r: Ride, tricks: Trick[], syncBonus = 0) {
  // Treat a combined aerial as a set, so adding or removing a move cannot
  // pay again for a trick that was already part of the previous landing.
  const fresh = tricks.filter(trick => !r.lastTricks.includes(trick));
  if (tricks.length) r.lastTricks = tricks;
  if (!fresh.length) {
    if (tricks.length) r.chain = 0;
    r.bonus += syncBonus;
    if (syncBonus) announce(r, 'SYNC +' + syncBonus);
    else if (tricks.length) announce(r, 'REPEAT +0');
    return;
  }

  const flip = fresh.includes('backflip'), spin = fresh.includes('spin');
  const kick = fresh.includes('kickflip'), slam = fresh.includes('slam');
  const nose = fresh.includes('nose');
  const value = (flip && spin ? 175 : flip ? 75 : spin ? 65 : 0)
    + (kick ? (flip || spin ? 150 : 100) : 0)
    + (slam ? 50 : 0) + (nose ? noseWalkPoints : 0);
  r.chain = Math.min(5, r.chain + 1);
  const bonus = value * r.chain + syncBonus;
  r.bonus += bonus;
  const name = nose ? 'NOSE' : kick ? (flip && spin ? 'CORK + KICK' : 'KICKFLIP')
    : flip && spin ? 'CORK' : flip ? 'FLIP' : spin ? 'SPIN' : 'SLAM';
  announce(r, name + ' +' + bonus);
}

function land(r: Ride) {
  r.spray = r.slamFrom ? .38 : .24;
  if (r.slamFrom) r.tuck = .58;
  if (r.cleared) {
    const tricks: Trick[] = [];
    if (r.backflip) tricks.push('backflip');
    if (r.spun) tricks.push('spin');
    if (r.kickflip === 1) tricks.push('kickflip');
    if (r.slamFrom) tricks.push('slam');
    awardTricks(r, tricks, r.synced ? 100 : 0);
  }
  r.velocity = r.rotation = r.slamFrom = r.yaw = 0;
  r.kickflip = 0;
  r.kicking = false;
  r.synced = r.cleared = r.spun = r.backflip = r.spinning = false;
  if (r.walkQueued) startWalk(r);
}

function updateRider(r: Ride, dt: number) {
  if (r.walk) {
    r.walk = Math.max(0, r.walk - dt);
    // Require a new encounter between paid walks, even in long quiet stretches.
    if (!r.walk && r.lastWalk !== r.passed) {
      awardTricks(r, ['nose']);
      r.lastWalk = r.passed;
    }
  }
  if (r.spinning) {
    r.yaw = Math.min(1, r.yaw + dt / spinDuration);
    if (r.yaw === 1) {
      r.spinning = false;
      r.spun = r.airTime > 0;
      if (!r.airTime && r.walkQueued) startWalk(r);
    }
  }
  if (!r.airTime) return;
  if (r.kicking) {
    r.kickflip = Math.min(1, r.kickflip + dt / kickDuration);
    if (r.kickflip === 1) r.kicking = false;
  }
  r.airTime = Math.max(0, r.airTime - dt);
  if (r.slamFrom) {
    r.height = r.slamFrom * r.airTime / slamDuration;
    r.velocity = -r.slamFrom / slamDuration;
  } else {
    const f = r.airTime / flight;
    if (r.backflip) r.rotation = Math.min(1, r.rotation + dt / flipDuration);
    // Ease into the extra lift without changing the landing time or snapping upwards.
    const lift = 56 + 18 * Math.sin(r.rotation * Math.PI / 2);
    r.height = 4 * lift * f * (1 - f);
    r.velocity = 4 * lift * (2 * f - 1) / flight;
  }
  if (!r.airTime) land(r);
}

const intro: Encounter['kind'][] = ['rock', 'dolphin', 'shark', 'gull', 'barrel', 'lowGull'];

function schedule(r: Ride, width: number, random: () => number) {
  if (r.next - r.course > 4) return;
  const level = Math.min(5, 1 + Math.floor(r.time / 12));
  const roll = random();
  const pair = level >= 3 && r.count % 6 === 3;
  const kind = intro[r.count] ?? (pair ? 'shark' : roll < .17 ? 'dolphin' : roll < .30 ? 'gull'
    : roll < .42 ? 'lowGull' : roll < .71 ? 'shark' : roll < .9 ? 'rock' : 'barrel');
  const eta = r.next - r.course;
  r.encounters.push({ kind, eta, cleared: false, beforeFlock: pair });
  // Leave time to clear the shark, slam, and duck under the flock, even with boost.
  if (pair) {
    // Account for both collision radii, then leave 340ms of open water at base pace.
    const gap = (25 + 19) / approachSpeed(r, width) + .34;
    r.encounters.push({ kind: 'flock', eta: eta + gap, cleared: false });
  }
  r.count++;
  r.next += pair ? 1.95 : 2.1 - .17 * level + random() * .48;
}

export const gullHeight = (kind: Encounter['kind']) => kind === 'gull' ? 60 : 27;

export function cue(r: Ride) {
  const next = r.encounters.find(e => !e.cleared && e.eta > -.25);
  if (!next || next.eta > pace(r) * 1.05) return '';
  if (next.beforeFlock) return next.eta / pace(r) > .55 ? 'SHARK + GULLS' : 'JUMP + SLAM';
  if (next.kind === 'flock') return r.airTime ? 'SLAM' : 'DUCK';
  if (next.kind === 'lowGull') return 'DUCK';
  if (next.kind === 'gull') return 'STAY LOW';
  if (next.kind === 'dolphin') return 'SYNC';
  return next.eta / pace(r) < .55 ? 'JUMP' : next.kind.toUpperCase();
}

// Travel advances independently of the clock. A boost brings hazards closer
// without resetting the base acceleration or speeding up jumps and animations.
export function advanceRide(r: Ride, dt: number, width: number, random = Math.random) {
  const previous = wave(r);
  const travel = dt * pace(r);
  r.time += dt;
  r.course += travel;
  r.distance += speed(r) * travel;
  for (const key of ['messageTime', 'spray', 'boost', 'cooldown', 'tuck'] as const) {
    r[key] = Math.max(0, r[key] - dt);
  }
  if (wave(r) !== previous) announce(r, 'WAVE ' + wave(r));
  schedule(r, width, random);
  updateRider(r, dt);
  const scroll = approachSpeed(r, width);
  for (const e of r.encounters) {
    e.eta -= travel;
    if (e.cleared) continue;
    const { kind, eta } = e;
    const dx = eta * scroll;
    if (kind === 'dolphin') {
      if (Math.abs(dx) < 19 && r.height > 34 && Math.abs(r.height - leap(kind, eta)) < 19) {
        r.synced = r.cleared = e.cleared = true;
        announce(r, 'SYNC');
      } else if (dx < -19) {
        e.cleared = true;
      }
    } else if (kind === 'gull' || kind === 'lowGull' || kind === 'flock') {
      const x = dx - noseOffset(r);
      const top = r.height + (crouching(r) ? 17 : 28);
      const hit = (altitude: number) => top > altitude - 5 && r.height - 2 < altitude + 5;
      if (Math.abs(x) < 19 && (hit(gullHeight(kind)) || (kind === 'flock' && hit(60)))) return false;
      if (x < -19) {
        e.cleared = true;
        if (r.airTime) r.cleared = true;
        else if (kind !== 'gull') {
          // Obstacle bonuses are independent of trick variety: simply ducking
          // under a bird cannot make a repeated trick eligible again.
          const bonus = kind === 'flock' ? 150 : 40;
          r.bonus += bonus;
          announce(r, (kind === 'flock' ? 'GAP' : 'DUCK') + ' +' + bonus);
        }
      }
    } else {
      const reach = kind === 'shark' ? 25 : 21;
      const top = kind === 'shark' ? 16 + leap(kind, eta) : kind === 'rock' ? 16 : 20;
      if (Math.abs(dx) < reach && r.height < top) return false;
      if (dx <= -reach) r.cleared = e.cleared = true;
    }
    if (e.cleared) r.passed++;
  }
  if (r.encounters[0]?.eta < -1.5) r.encounters.shift();
  return true;
}
