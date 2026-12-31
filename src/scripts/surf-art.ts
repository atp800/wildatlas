export type Hazard = { x: number; rock: boolean };
type SurfFrame = {
  clock: number; distance: number; rider: number; height: number; velocity: number;
  score: number; best: number; phase: 'ready' | 'riding' | 'paused' | 'wipeout'; hazards: Hazard[];
};

const ink = '#192a40', cream = '#fff6d8', foam = '#effff3';
const colours: Record<string, string> = {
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

// Each row stores five bits of the arcade lettering.
const letters: Record<string, number[]> = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16], I:[31,4,4,4,4,4,31],
  L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17],
  O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
  W:[17,17,17,21,21,21,10],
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
  const { clock: t, distance, rider, height, velocity, hazards, phase } = state;
  const width = ctx.canvas.width;
  const mid = Math.round(width / 2);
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
  for (const hazard of hazards) {
    const y = waterline + Math.sin(4*t + hazard.x * .04);
    ctx.save();
    ctx.translate(Math.round(hazard.x), Math.round(y));
    if (hazard.rock) {
      ctx.scale(1, 1.5);
      sprite(rock, -13, -12);
    } else {
      ctx.rotate(.2 * Math.sin(3*t));
      sprite(barrel, -9, -20);
    }
    ctx.restore();
    box(hazard.x - 14, y, 29, 2, foam);
    box(hazard.x - 9, y + 3, 19, 1, '#64e4cb');
  }

  const deck = waterline - height + Math.sin(t * 4) * 1.3;
  if (height < 2) splash(rider - 18, deck, 31);
  ctx.save();
  ctx.translate(rider, Math.round(deck));
  ctx.rotate(phase === 'wipeout' ? -.5 : -velocity * .0011 - .045 + .04 * Math.sin(4*t));
  sprite(board, -24, -4);
  sprite(goat, -16, -31);
  for (let i = 0; i < 16; i++) {
    const y = Math.sin(t * 9 - i * .42) * i * .13 - 16 - i * .16;
    box(-1 - i, y - 1, 1, 5, ink);
    box(-1 - i, y, 1, 3, '#ed4133');
  }
  ctx.restore();

  const record = 'BEST ' + state.best + 'M';
  const score = state.score + 'M';
  word(record, width - 10 - record.length * 6, 9);
  if (phase !== 'ready') word(score, width - 10 - score.length * 6, 21);
  if (phase === 'ready') {
    word('ENDLESS', mid - 62, 25, 3);
    word('SURF', mid - 58, 54, 5);
  } else if (phase !== 'riding') {
    const title = phase === 'paused' ? 'PAUSED' : 'WIPEOUT';
    const scale = width < 340 ? 3 : 4;
    word(title, mid - Math.round((title.length * 6 - 1) * scale / 2), 49, scale);
    word(score, mid - score.length * 6, 86, 2);
  }
}
