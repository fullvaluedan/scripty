// Approved script, split into caption chunks in spoken order.
// Each chunk carries the beat it belongs to. Timing is derived from word count.

export const CHUNKS = [
  ['hook', 'Everyone is making AI videos with code.'],
  ['loop', 'But nobody tells you why these videos keep going viral,'],
  ['loop', "and I'll tell you at the end."],
  ['diff', 'First, the difference.'],
  ['slot', 'Regular AI video feels like magic.'],
  ['slot', "But it's a slot machine."],
  ['slot', 'Same prompt, random result every time.'],
  ['code', 'Code is consistent.'],
  ['code', 'Same instructions, exact same video every time.'],
  ['order', 'Think of ordering a pancake.'],
  ['waiterAI', 'Regular AI is the waiter who brings you a waffle,'],
  ['waiterAI', 'then a taco,'],
  ['waiterAI', 'then a live goose.'],
  ['waiterCode', 'Code is the waiter who brings you the pancake.'],
  ['waiterCode', 'Every single time.'],
  ['goose', 'The goose is still in my kitchen.'],
  ['goose', 'He pays rent now.'],
  ['kicker', 'So yeah. Regular AI got me a roommate.'],
  ['kicker', 'Code got me breakfast.'],
  ['half', 'Getting the same video every time sounds like the whole point.'],
  ['half', "Except it's only half of it."],
  ['edit', 'Want to change one word?'],
  ['edit', 'With code, you change that one line'],
  ['edit', 'and the video updates.'],
  ['edit', 'Everything else stays the same.'],
  ['edit', 'You never start over.'],
  ['cost', 'Compared to generating AI video,'],
  ['cost', 'running code is practically free.'],
  ['batch', 'Need ten versions to test?'],
  ['batch', 'Swap the text, hit run, done.'],
  ['viral', 'Now the viral part.'],
  ['viral', 'These videos look clean and expensive,'],
  ['viral', 'but they take minutes to make.'],
  ['viral', 'So creators post more, test more hooks,'],
  ['viral', 'and the winners spread.'],
  ['comments', 'Plus everyone in the comments asks how you made it.'],
  ['cta', 'Comment "please send me the guide"'],
  ['cta', "and I'll send it to you."],
];

export const FPS = 30;
const TOTAL_WORDS = CHUNKS.reduce((n, c) => n + c[1].split(/\s+/).length, 0);
const TARGET = 57.5; // seconds of speech, keeps the short inside 40 to 60 seconds
const WPS = TOTAL_WORDS / (TARGET - CHUNKS.length * 0.1 - 17 * 0.12 - 0.2);
const words = (s) => s.split(/\s+/).filter(Boolean).length;

// Build timed chunks
let t = 0.2;
export const CAPTIONS = CHUNKS.map(([beat, text], i) => {
  const prev = CHUNKS[i - 1];
  if (prev && prev[0] !== beat) t += 0.12; // small breath between beats
  const d = words(text) / WPS + 0.1;
  const c = { i, beat, text, start: t, end: t + d };
  t += d;
  return c;
});
export const DURATION = Math.ceil((t + 1.2) * 10) / 10;

// Beat ranges
export const BEATS = {};
for (const c of CAPTIONS) {
  const b = (BEATS[c.beat] ||= { name: c.beat, start: c.start, end: c.end, chunks: [] });
  b.end = c.end;
  b.chunks.push(c);
}
// extend each beat to the start of the next so there are no gaps
const order = Object.values(BEATS);
order.forEach((b, i) => { b.end = order[i + 1] ? order[i + 1].start : DURATION; });

export function beatAt(time) {
  for (const b of order) if (time >= b.start && time < b.end) return b;
  return time < order[0].start ? order[0] : order[order.length - 1];
}
export function captionAt(time) {
  let cur = null;
  for (const c of CAPTIONS) if (time >= c.start - 0.05) cur = c;
  return cur;
}
// which chunk index inside the current beat (0..n-1) and local progress
export function chunkInBeat(b, time) {
  let k = 0;
  b.chunks.forEach((c, i) => { if (time >= c.start - 0.05) k = i; });
  const c = b.chunks[k];
  return { k, u: clamp01((time - c.start) / (c.end - c.start)), c };
}

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ease = (x) => { x = clamp01(x); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
export const back = (x) => { x = clamp01(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export const lerp = (a, b, x) => a + (b - a) * x;
// deterministic pseudo random
export function rand(seed) { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// The one-word edit used in the "change one word" beat
export const EDIT = { before: 'Breakfast', after: 'Brunch', lineIndex: 2 };
export const CODE_LINES = (word) => [
  'const scene = makeScene({',
  '  bg: "kitchen",',
  `  sign: "${word} is served",`,
  '  waiter: "code",',
  '  plate: "pancake",',
  '});',
  'render(scene);',
];
