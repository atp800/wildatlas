import { approachSpeed, leap, crouching, cue, gullHeight, metres, noseOffset, points, walkDuration, wave, type Ride } from './surf-ride';

type SurfFrame = {
  clock: number; run: Ride; best: number; phase: 'ready' | 'riding' | 'paused' | 'wipeout';
};

const ink = '#192a40', cream = '#fff6d8', foam = '#effff3';
const colours: Record<string, string> = {
  n: '#354466', m: '#6f89aa', q: '#158fa6',
  x: ink, w: cream, b: '#b1c8c5', p: '#f99b81', a: '#99583b', h: '#e9a64f',
  r: '#ed4133', o: '#ff914d', y: '#ffda59', g: '#5de4e0', d: '#535363',
};

// Hand-pixelled profile. The hooves sit on the deck at the sprite origin.
const goat = [
  '..............xxxxx................',
  '.............xxhhhaxx...xxxx.......',
  '...............xxhhhaaxxahhaxx.....',
  '.................xxhhaaxxahhax.....',
  '...................xhhaxxxahaax....',
  '...................xahhaxwwwwxx....',
  '..............xxxxxxwwwwwwwwwwx....',
  '..............xwwbbwwwwwwwwwwwwx...',
  '...............xpppwwxxxxxxxxxxxx..',
  '................xxxwwxggxxxxggxx...',
  '...................xwxxgxxxxxgxx...',
  '..................xbwwxxxxwwxxxwx..',
  '.................xbwwwbwwwwwwwwwwx.',
  '...xx...........xxbwwwbwwwwwbbbxx..',
  '...xwx.........xroxxwwwbwwwbpppx...',
  '...xbwxxxxxxxxxrrrooxwwbbxxxxxx....',
  '....xbwwwwwwwwwxxrrroxxbxwwx.......',
  '.....xwwwwwwwwwwwxxrrrxxbwwx.......',
  '....xwwwwwwwwwwwwwwxxx..xwx........',
  '....xwwwwwwwwwwwwwwwx...xx.........',
  '....xbwwwwwwwwwwwwwbx..............',
  '....xbwwwbwwwwwwwwbbx..............',
  '....xbwwbbbwwwwbwwbbx..............',
  '....xwwbxxbbbbbxwwwxx..............',
  '...xbwbxbxxxxxxxbwwxbx.............',
  '...xwwxxbx....xxbwwxbx.............',
  '..xwwx.xbx....xbxxwwxbx............',
  '..xwbx.xbx....xbx.xwwxx............',
  '..xxxx.xxx....xxx.xxxx.............',
];
// End-on poses alternate with the mirrored profile during a horizontal 360.
const facing = [
  '..xx........xx..',
  '..xhx......xhx..',
  '...xax....xax...',
  '...xhhxxxxhhx...',
  '...xxwwwwwwxx...',
  'xxxxwwwwwwwwxxxx',
  'xppwwwwwwwwwwppx',
  '.xxxxxxxxxxxxxx.',
  '...xggxxxxggx...',
  '...xxxxwwxxxx...',
  '...xwwwwwwwwx...',
  '....xwwppwwx....',
  '....xbxppxbx....',
  '....xxwwwwxx....',
  '...xrrxwwxrrx...',
  '...xrrrxxrrrx...',
  '...xwwwwwwwwx...',
  '...xbwwwwwwbx...',
  '...xbwwwwwwbx...',
  '...xbwwwwwwbx...',
  '...xbbwwwwbbx...',
  '...xwwbbbbwwx...',
  '...xwwxxxxwwx...',
  '...xwbx..xbwx...',
  '...xwbx..xbwx...',
  '...xwbx..xbwx...',
  '...xwbx..xbwx...',
  '...xxxx..xxxx...',
];
const away = facing.map((row, i) => i < 7 || i > 15 ? row :
  i < 13 ? '...xbbwwwwbbx...' : '...xrrrrrrrrx...');
const gull = [
  '.....xxxx....................',
  '....xwwwwx...................',
  '....xwxwwwxxxx...............',
  '.xxxwwwwwwwwwwxxxx......xxxx.',
  'xyyyxwwwwwwwwwwwwwxxxxxxbbx..',
  '.xxx.xwwwwwwwwwwwwwwwwwxxx...',
  '......xxwwwwwwwwwwbbbbxx.....',
  '........xxbbbbbbxxxxxx.......',
  '..........xxxxxx.............',
];
const board = [
  '..............................................xxx',
  '..........................................xxxxxyx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxyyyox.',
  '.xyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyooxx..',
  '..xoooooooooooooorrrrrrrrrrrrrrrrrrrrrrooxxxx....',
  '...xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx........',
  '.....xrrrx.......................................',
  '.....xrx.........................................',
  '.....xx..........................................',
];
const rock = [
  '...........xxxxx...........',
  '..........xdddbxx..........',
  '.........xddddbbbx.........',
  '........xdddxddbbx.........',
  '......xxdddxxdddbbx........',
  '.....xdddddxxxdddbbx.......',
  '....xddddxxxxxxdddbx.......',
  '....xddxxxxxddxxdddbx......',
  '...xddxxxxxddxxxxdddbxxx...',
  '..xxxxxxxxddxxxxxxddddbbx..',
  '.xxxxxxxxxxxxxxxxxxxxdddbx.',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxx',
];
const barrel = [
  '...xxxxxxxxxxxx...',
  '..xdwwbbbbbbbbdx..',
  '..xxxxxxxxxxxxxx..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xxxxxxxxxxxxxx..',
  '..xdwwbbbbbbbbdx..',
  '..xxxxxxxxxxxxxx..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xxxxxxxxxxxxxx..',
  '..xdwwbbbbbbbbdx..',
  '..xxxxxxxxxxxxxx..',
  '..xarroooorrrrax..',
  '..xarroooorrrrax..',
  '..xxxxxxxxxxxxxx..',
];

const shark = [
  '......................xx.......................',
  '.....................xnx.......................',
  '....................xnnx.......................',
  '..................xxmnnx.......................',
  '.................xmmnnnx.......................',
  '................xmmnnnnx.....................xx',
  '...............xmmnnnnnnx...................xnx',
  '.............xxmmnnnnnnnx..................xnnx',
  '..........xxxmmmmnnnnnnnnxxx..............xmnnx',
  '.......xxxmmmmmmmmmmmmmmmmmmxxxx.........xmnnx.',
  '....xxxmmmmmmmmmmnnmmmmmmmmmmmmmxxxx...xxmnnx..',
  '..xxmmmmmmmmmmmnmmnmmnmmmmmmmmmmmmmmxxxmmnnx...',
  '.xmmmmxwmmmmmmnmmnmmnmmmmmmmmmmmmmmmmmmnnnx....',
  'xmmmmmxxmmmmmnnmnnmnnmmmmmmbbbbbbbmmmmmmnnx....',
  'xwwwbbbbbbbbbmmmmmmbbbbbbbmnnnxxxbbbbxxmmnnx...',
  '.xxxwxxwxxwxxbbwwwwwwwwwwbbxnnnnxwxxx..xxnnnx..',
  '...xrxrxrxrxxwwwwwwwwwwwwwwxxnnnnx.......xxnx..',
  '....xxwxwxwxwwwwwwwwwwwwwwwwxxxnnnx........xx..',
  '......xxwwwwwwwwwwwwwwwwxxxx...xxxx............',
  '........xxxxxxxxxxxxxxxx.......................',
];
const dolphin = [
  '.....................xx..................',
  '...................xxqx..................',
  '.................xxqqqx..................',
  '...............xxggqqqx..................',
  '...........xxxxggggqqqqxxx...............',
  '.........xxgggggqqqqqqqqqqxx.............',
  '.......xxggggqqqqqqqqqqqqqqqxx...........',
  '......xggggqqqqqqqqqqqqqqqqqqqx..........',
  '.....xggqqqqqqqqqbbbbbbbbqqqqqqx.........',
  '.....xgqxxqqqqbbbwwwwwwwwbbqqqqqx........',
  '.xxxxqqqxwqbbbwwqqxxwwwwwwwbxqqqqx..xxx..',
  'xgggqqqbbbbwwwwwxqqqxxwxxxxx.xqqqx.xgggx.',
  'xwwwwwxxwwwwwwwwxxqqqqx.......xqqxxqqxx..',
  '.xxxxx..xxxxxxxx..xxxxxx.......xqqqqx....',
  '.............................xxqqqqx.....',
  '............................xqqqxxx......',
  '............................xxxx.........',
];

// Each row stores five bits of the arcade lettering.
const letters: Record<string, number[]> = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16], I:[31,4,4,4,4,4,31],
  L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17],
  O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
  W:[17,17,17,21,21,21,10], V:[17,17,17,17,17,10,4], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], C:[15,16,16,16,16,16,15], '+':[0,4,4,31,4,4,0],
  G:[15,16,16,23,17,17,15],
  H:[17,17,17,31,17,17,17], K:[17,18,20,24,20,18,17], J:[7,2,2,2,2,18,12],
  0:[14,17,19,21,25,17,14], 1:[4,12,4,4,4,4,14], 2:[14,17,1,2,4,8,31],
  3:[30,1,1,14,1,1,30], 4:[2,6,10,18,31,2,2], 5:[31,16,16,30,1,1,30],
  6:[14,16,16,30,17,17,14], 7:[31,1,2,4,8,8,8], 8:[14,17,17,14,17,17,14],
  9:[14,17,17,15,1,1,14],
};

function noise(i: number) {
  const value = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}
const wrap = (x: number, width: number) => ((x % width) + width) % width;

export function drawSurf(ctx: CanvasRenderingContext2D, state: SurfFrame) {
  const { clock: t, run, phase } = state;
  const { distance, height, velocity } = run;
  const width = ctx.canvas.width;
  const mid = Math.round(width / 2);
  const rider = Math.round(width * .21);
  const sun = Math.round(width * .765);
  const sea = 83;
  const waterline = 132;
  const box = (x: number, y: number, w: number, h: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function sprite(rows: string[], x: number, y: number) {
    rows.forEach((row, i) => {
      for (let j = 0; j < row.length; j++) {
        if (row[j] !== '.') box(x + j, y + i, 1, 1, colours[row[j]]);
      }
    });
  }
  function word(text: string, x: number, y: number, scale = 1) {
    function layer(offset: number, stroke: number, colour: string) {
      [...text].forEach((char, i) => {
        letters[char]?.forEach((bits, row) => {
          const slant = scale > 1 ? Math.round((3 - row) * scale / 4) : 0;
          for (let bit = 0; bit < 5; bit++) {
            if (bits & (16 >> bit)) {
              box(x + (i * 6 + bit) * scale + slant - stroke, y + row * scale + offset - stroke,
                scale + stroke * 2 + (scale > 1 ? 1 : 0), scale + stroke * 2, colour);
            }
          }
        });
      });
    }
    if (scale > 1) {
      layer(3, 2, ink);
      layer(2, 1, '#e76c43');
      layer(0, 1, ink);
    }
    layer(0, 0, scale > 1 ? cream : ink);
  }

  // Sunset, bands of high cloud and the last slivers of sun above the horizon.
  const sky = ['#b986a5','#d78891','#f19382','#ffa37c','#ffb77e','#ffcb89','#ffdc9d','#ffe5af'];
  sky.forEach((c, i) => box(0, i * 11, width, 11, c));
  for (let y = -25; y <= 18; y++) {
    const half = Math.round(Math.sqrt(625 - y * y));
    if (![1, 7, 12, 13, 17].includes(y)) box(sun - half, 65 + y, half * 2, 1, '#fff7c2');
  }
  for (let i = 0; i < 13; i++) {
    const x = wrap(noise(i) * (width + 90) - distance * .018 - t, width + 90) - 65;
    const y = 10 + noise(45 + i) * 58;
    const c = y < 35 ? '#ffb094' : '#ffdda2';
    box(x, y, 32, 2, c);
    box(x + 10, y - 2, 14, 2, c);
    box(x + 16, y - 3, 5, 1, c);
    box(x + 35, y + 1, 10, 1, c);
  }
  for (let i = 0; i < 4; i++) {
    const x = wrap(width * .28 + i * 12 - t * 3, width);
    const y = 30 + Math.sin(i * 4) * 6 + 2 * Math.sin(t * 1.8 + i);
    box(x, y, 2, 1, ink);
    box(x - 2, y - 1, 2, 1, ink);
    box(x + 2, y - 1, 2, 1, ink);
  }
  for (let x = 0; x < width; x++) {
    const k = x + distance * .035;
    const hill = 9 + 6 * Math.sin(k * .034) + 3 * Math.sin(k * .09) + 1.4 * Math.sin(k * .21);
    const h = Math.round(hill * Math.min(1, Math.abs(x - sun) / 55));
    box(x, sea - h, 1, h, '#ce7678');
    const coast = Math.max(0, 1 - Math.min(x / (width * .36), (width - x) / (width * .18)));
    const land = Math.round(coast * (22 + 5 * Math.sin(k * .11) + 3 * Math.sin(k * .28) + noise(x) * 3));
    box(x, sea - land, 1, land, '#644a65');
    box(x, sea - Math.floor(land * .53), 1, Math.ceil(land * .53), '#363952');
  }
  function palm(x: number, h: number, dir: number) {
    const y = sea - h - 4;
    const tip = x + dir * h * .22;
    for (let i = 0; i <= h; i++) box(x + dir * h * .22 * (1 - (i/h) ** 2), y + i, 2 + i/h * 2, 1, ink);
    for (const side of [-1, 1]) {
      for (let leaf = 0; leaf < 3; leaf++) {
        const length = h * [.32,.5,.37][leaf];
        for (let j = 0; j <= length; j++) {
          const f = j / length;
          const sag = h * (.43 * f * f - (.65 - leaf * .25) * f);
          box(tip + side * j, y + sag, 1, 1 + 4 * Math.sin(f * Math.PI) + (j % 4 === 0 ? 2 : 0), ink);
        }
      }
    }
  }
  palm(6, 44, 1);
  palm(32, 26, 1);
  palm(width - 9, 36, -1);
  palm(width - 28, 22, -1);

  box(0, sea, width, 82, '#319eab');
  box(0, sea, width, 6, '#688591');
  box(0, sea + 6, width, 6, '#438b9a');
  for (let i = 0; i < width * .45; i++) {
    const y = noise(i + 9) * 38;
    const x = wrap(noise(i + 15) * width - distance * (.06 + y * .009) + 3 * Math.sin(2*t+i), width);
    const reflection = Math.abs(x - sun) < (29 - y * .5) * noise(i + 8);
    box(x, sea + y, 2 + noise(i) * 10, 1, reflection ? '#ffde94' : i % 2 ? '#80d4c9' : '#2c7e92');
  }

  // A crest follows the board. Separate scrolling bands give the shallows depth.
  for (let x = 0; x < width; x++) {
    const k = x + distance * .48 + t * 8;
    const far = 109 + 4 * Math.sin(k * .06) + 2 * Math.sin(k * .13);
    box(x, far, 1, 30, '#22869a');
    box(x, far, 1, 2, '#48b8b3');
    const rise = 30 * Math.exp(-(((x - rider + 54) / 25) ** 2));
    const y = waterline - rise + 1.5 * Math.sin(k * .095) + Math.sin(k * .21);
    box(x, y, 1, 164 - y, '#0e5775');
    box(x, y, 1, 16 + rise * .7, '#117e91');
    box(x, y, 1, 8 + rise * .5, '#1bafae');
    box(x, y, 1, 4 + rise * .3, '#64e4cb');
    box(x, y - 1, 1, 2 + noise(x) * 2 + rise * .12, foam);
  }
  for (let i = 0; i < width * .24; i++) {
    const x = wrap(noise(i + 33) * width - distance * 1.2 - t * 14, width);
    box(x, 140 + noise(i) * 25, 3 + noise(i + 2) * 10, 1, i % 2 ? '#1c96a1' : '#48b9b8');
  }
  function splash(x: number, y: number, size: number) {
    for (let i = 0; i < 24; i++) {
      const f = wrap(t * 1.8 + noise(i), 1);
      box(x - f * size * noise(i + 22), y - f * (1 - f) * size * noise(i + 64), 2, 2, foam);
    }
  }
  splash(rider - 44, 106, 48);
  // Each pod crosses from right to left, resurfacing twice. Reset only off-screen.
  if (phase === 'ready') {
    const pass = Math.floor((t + 1) / 5.6);
    const age = (t + 1) - pass * 5.6;
    const pair = pass % 3 === 1;
    for (let i = 0; i < (pair ? 2 : 1); i++) {
      const elapsed = age - i * .55;
      const x = width * (1.085 - elapsed * .265);
      const surface = 112 + i * 6;
      const arc = (elapsed - (elapsed < 2 ? 1 : 3)) / .84;
      if (Math.abs(arc) > 1) continue;
      const elevation = (i ? 41 : 48) * (1 - arc * arc) - 21;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, surface);
      ctx.clip();
      ctx.translate(Math.round(x), Math.round(surface - elevation));
      ctx.rotate(-arc * 1.1);
      const size = i ? .73 : .92;
      ctx.scale(size, size);
      sprite(dolphin, -20, -9);
      ctx.restore();
      if (Math.abs(elevation) < 11) {
        box(x - 11, surface, 22, 2, foam);
        splash(x + 8, surface, 26);
      }
    }
  }
  const scroll = approachSpeed(run, width);
  const encounters = run.encounters;
  for (const { kind, eta, cleared } of encounters) {
    const x = rider + eta * scroll;
    if (x < -30 || x > width + 30) continue;
    const y = waterline + Math.sin(4*t + x * .04);
    if (kind === 'gull' || kind === 'lowGull' || kind === 'flock') {
      const heights = kind === 'flock' ? [27, 60] : [gullHeight(kind)];
      for (const altitude of heights) {
        const cy = waterline - altitude + Math.sin(t * 6 + altitude);
        sprite(gull, x - 14, cy - 4);
        // Feather tips trail the leading edge through the upstroke.
        for (let i = 0; i < 15; i++) {
          const flap = Math.sin(11*t + altitude - i * .05);
          const wing = cy - 1 + flap * i * .8 - Math.sin(i * .2) * 4;
          const depth = Math.round(6 - i * .32);
          box(x - 3 + i, wing - 1, 1, depth + 2, ink);
          box(x - 3 + i, wing, 1, depth, i > 10 ? '#535363' : foam);
        }
      }
      continue;
    }
    const lift = leap(kind, eta);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (kind === 'rock') {
      ctx.scale(1, 1.5);
      sprite(rock, -13, -12);
    } else if (kind === 'barrel') {
      ctx.rotate(.2 * Math.sin(3*t));
      sprite(barrel, -9, -20);
    } else {
      // Submerge the tail on take-off and the nose as the animal dives.
      ctx.beginPath();
      ctx.rect(-32, -100, 64, 101);
      ctx.clip();
      if (kind === 'shark') {
        ctx.translate(0, -5 - lift);
        ctx.rotate(Math.max(-.33, Math.min(.33, eta)) * lift / 18);
        ctx.scale(1.08, 1.25);
        sprite(shark, -23, -10);
      } else {
        // Keep the dolphin just below the board when the two jumps line up.
        ctx.translate(0, 5 - lift * .7);
        ctx.rotate(Math.max(-.86, Math.min(.86, eta * 1.6)));
        sprite(dolphin, -20, -9);
        if (!cleared && phase === 'riding') {
          // A gold sparkle marks a friendly encounter, even before it leaps.
          box(-1, -20, 2, 10, ink);
          box(-5, -16, 10, 2, ink);
          box(-2, -17, 4, 4, '#ffcf48');
          box(-1, -18, 2, 6, cream);
        }
      }
    }
    ctx.restore();
    if (lift < 18) {
      box(x - 14, y, 29, 2, foam);
      box(x - 9, y + 3, 19, 1, '#64e4cb');
      if (lift > 0) splash(x + 11, y, 36);
    }
  }

  const deck = waterline - height + Math.sin(t * 4) * 1.3;
  if (height < 2) splash(rider - 18, deck, 31);
  if (run.spray > 0) splash(rider + 20, deck, 56 * run.spray / .24);
  if (run.boost && !height) {
    for (let i = 0; i < 6; i++) {
      box(rider - 28 - wrap(t * 130 + i * 16, 42), deck - i * 3, 10, 1, cream);
    }
  }
  if (run.spinning || run.backflip || run.kicking || run.synced) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 + 6*t;
      box(rider + Math.cos(angle) * 29, deck - 13 + Math.sin(angle) * 29, 2, 2, i % 2 ? foam : '#ffcc44');
    }
  }
  ctx.save();
  // Turn about the centre of the rider and board together.
  ctx.translate(rider, Math.round(deck) - 13);
  const pitch = run.slamFrom ? .28 : -velocity * .0011 - .045 + .04 * Math.sin(4*t);
  ctx.rotate(phase === 'wipeout' ? -.5 : pitch - run.rotation * Math.PI * 2);
  ctx.translate(0, 13);
  const angle = run.yaw * Math.PI * 2;
  const side = Math.cos(angle);
  const endOn = Math.abs(side) < .48;
  const step = Math.sin(12 * Math.PI * run.walk / walkDuration);
  ctx.save();
  ctx.scale(side < 0 ? -1 : 1, 1);
  ctx.scale(Math.max(.24, Math.abs(side)), 1);
  ctx.rotate(.17 * Math.sin(angle));
  const roll = run.kickflip * Math.PI * 2;
  const separation = Math.sin(roll / 2);
  ctx.translate(0, separation * 6);
  if (run.kicking) {
    // Show the striped deck and contrasting underside as the board rolls
    // longitudinally, with the fin changing sides on the second half-turn.
    const face = Math.sin(roll);
    const depth = Math.round(2 + 5 * Math.abs(face));
    const fin = Math.round(7 * Math.cos(roll));
    box(-19, Math.min(0, fin), 4, Math.abs(fin), ink);
    for (let x = -23; x <= 24; x++) {
      const half = Math.round(depth * Math.sqrt(1 - (x / 25) ** 2));
      const y = x > 17 ? -Math.round((x - 17) / 3) : 0;
      box(x, y - half, 1, half * 2 + 1, ink);
      const stripe = Math.abs(x + 9) < 2 || Math.abs(x + 15) < 2;
      box(x, y - half + 1, 1, Math.max(0, 2 * half - 1),
        face > 0 ? (stripe ? cream : '#ed4133') : (stripe ? '#ed4133' : '#ffda59'));
    }
  } else sprite(board, -24, -4);
  ctx.restore();
  ctx.translate(noseOffset(run), -2 - Math.abs(step) * 1.5 - separation * 7);
  if (crouching(run)) ctx.scale(1, .59);
  if (endOn) {
    sprite(run.yaw < .5 ? facing : away, -8, -28);
  } else {
    ctx.scale(Math.sign(side) * (.38 + .62 * Math.abs(side)), 1);
    if (run.walk) {
      sprite(goat.slice(0, 24), -16, -29);
      for (let i = 24; i < goat.length; i++) {
        const stride = Math.round(step * (i - 23) * .45);
        sprite([goat[i].slice(0, 12)], -16 + stride, i - 29);
        sprite([goat[i].slice(12)], -4 - stride, i - 29);
      }
    } else sprite(goat, -16, -29);
    for (let i = 0; i < 16; i++) {
      const y = Math.sin(t * 9 - i * .42) * i * .13 - 14 - i * .16;
      box(-1 - i, y - 1, 1, 5, ink);
      box(-1 - i, y, 1, 3, '#ed4133');
    }
  }
  ctx.restore();

  const record = 'BEST ' + state.best;
  const score = points(run) + ' PTS';
  word(record, width - 9 - record.length * 6, 8);
  if (phase !== 'ready') {
    const travelled = metres(run) + 'M';
    word(travelled, width - 9 - travelled.length * 6, 19);
    const compact = width < 235;
    const level = (compact ? 'W' : 'WAVE ') + wave(run);
    word(level, 39, 8);
    if (run.chain) word((compact ? 'X' : 'MIX X') + run.chain, 39, 19);
    if (phase === 'riding') {
      const liveScore = compact ? String(points(run)) : score;
      word(liveScore, mid - liveScore.length * 3, 8);
      const label = run.walk ? 'NOSE WALK' : run.slamFrom ? 'SLAM'
        : run.kicking ? 'KICKFLIP'
        : run.backflip && (run.spinning || run.spun) ? 'CORK'
        : run.spinning ? 'SPIN' : run.backflip ? 'BACKFLIP'
        : run.messageTime > 0 ? run.message : run.boost ? 'BOOST' : '';
      if (label) {
        const left = mid - label.length * 3;
        box(left - 4, 23, label.length * 6 + 7, 13, '#ffdb77');
        word(label, left, 26);
      }
      const notice = cue(run);
      if (notice) {
        const x = width - notice.length * 6 - 10;
        box(x - 4, 42, notice.length * 6 + 7, 15, ink);
        box(x - 3, 43, notice.length * 6 + 5, 13, notice === 'SLAM' ? '#ff9b74' : cream);
        word(notice, x, 46);
      }
    }
  }
  if (phase === 'ready') {
    word('SURF', mid - 46, 18, 4);
    word('GOAT', mid - 58, 54, 5);
  } else if (phase !== 'riding') {
    const title = phase === 'paused' ? 'PAUSED' : 'WIPEOUT';
    const scale = width < 340 ? 3 : 4;
    word(title, mid - Math.round((title.length * 6 - 1) * scale / 2), 49, scale);
    word(score, mid - score.length * 6, 85, 2);
  }
}
