// Music on the air, part two: accordion and fiddle, and strings for people with a boat they never use. How to read it is explained in songs.js.
const HOLD = 'x_______________', H3 = 'x___________';
export function land(add) {
  // ---- Sørlandssendinga: folk with accordion -----------------------------------------------------------------------------------
  const FOLK = { acc: ['accordion', -4, -0.18, 0.22], chop: ['accordion', -14, 0.25, 0.15, { m: 'c', len: 0.8 }], gtr: ['nylon', -7, 0.32, 0.2, { m: 'c', len: 1.6 }], bass: ['upright', -1, 0, 0.1, { m: 'b' }], fid: ['violin', -5, 0.18, 0.3], fl: ['whistle', -10, 0.1, 0.35], br: ['brush', -11, 0.15, 0.1], sh: ['shaker', -15, -0.2], clp: ['claps', -11, 0, 0.25] };
  add('vals-snekke', 'Vals for en gammel snekke', 'sorlandet', { bpm: 162, beats: 3, T: FOLK, P: {
    A: { ch: 'G G C G D D G G', chop: '....x...x...', gtr: '....x...x...', bass: '1...........|5...........', br: '....o...o...', acc: 'd5-4 b4-4 d5-4 | g5-8 b4-4 | e5-4 c5-4 e5-4 | d5-12 | f#5-4 d5-4 f#5-4 | a5-4 g5-4 f#5-4 | g5-4 d5-4 b4-4 | g4-8 r-4', fid: 'b4-12 | d5-12 | g5-12 | b4-12 | a4-12 | d5-12 | b4-12 | b4-8 r-4' },
    B: { ch: 'C C G G D7 D7 G D7', chop: '....x...x...', gtr: '....x...x...', bass: '1...........|5...........', br: '....o...o..o', acc: 'e5 f#5 g5-4 e5-4 | c6-8 b5-4 | b5 a5 g5-4 d5-4 | b5-12 | a5 b5 a5-4 f#5-4 | c6-4 a5-4 f#5-4 | g5-4 b5-4 d6-4 | a5-4 f#5-4 d5-4', fid: 'c5-8 e5-4 | e5-12 | d5-8 b4-4 | g5-12 | f#5-8 d5-4 | a4-12 | b4-4 d5-4 g5-4 | f#5-12' },
    C: { ch: 'Em Em Bm Bm C G Am D', chop: '....x...x...', gtr: '1...........'.replace('1', 'x'), bass: '1...........|5...........', br: '....o...o...', fid: 'e5-4 g5-4 b5-4 | b5-8 a5-4 | f#5-4 d5-4 b4-4 | d5-12 | e5-4 g5-4 e5-4 | d5-4 b4-4 g4-4 | c5-4 e5-4 a5-4 | f#5-8 d5-4', acc: 'g4-12 | g4-12 | f#4-12 | f#4-12 | g4-12 | g4-12 | e4-12 | a4-12' } },
    F: [['A', 'acc'], ['A', 'acc chop bass gtr br'], ['B', '*'], ['A', '*'], ['C', '*'], ['C', '*'], ['A', '*'], ['B', '*'], ['A', '*', { tr: 5 }], ['B', '*', { tr: 5 }], ['A', '*'], ['A', '*']] });
  add('reinlender', 'Reinlender på brygga', 'sorlandet', { bpm: 112, sw: 0.3, T: FOLK, P: {
    A: { ch: 'D D G D A A D D', chop: '..x...x...x...x.', gtr: 'x..x..x.x..x..x.', bass: '1.......5.......', br: 'o...x...o...x..o', sh: 'x.o.x.o.x.o.x.o.', fid: 'f#5-3 g5-1 a5 f#5 d5-4 a4-4 | d5-3 e5-1 f#5 d5 a4-8 | g5-3 a5-1 b5 g5 d5-4 b4-4 | a5-3 g5-1 f#5 a5 d5-8 | e5-3 f#5-1 g5 e5 c#5-4 a4-4 | g5-3 f#5-1 e5 c#5 a4-8 | d5-3 e5-1 f#5 a5 g5 e5 c#5-4 | d5-12 r-4' },
    B: { ch: 'Bm Bm G A Bm E A A7', chop: '..x...x...x...x.', gtr: 'x..x..x.x..x..x.', bass: '1.......5.......', br: 'o...x...o...x..o', sh: 'x.o.x.o.x.o.x.o.', acc: 'b4-3 c#5-1 d5 f#5 b5-4 f#5-4 | a5-3 g5-1 f#5 d5 b4-8 | b5-3 a5-1 g5 d5 b4-4 g5-4 | e5-3 f#5-1 g5 e5 c#5-8 | d5-3 c#5-1 b4 d5 f#5-4 b5-4 | g#5-3 a5-1 b5 g#5 e5-8 | a5-3 g#5-1 a5 b5 c#6-4 a5-4 | g5-4 e5-4 c#5-8' } },
    F: [['A', 'fid gtr'], ['A', '*'], ['B', '*'], ['A', '*'], ['B', '*'], ['A', 'fid bass br'], ['B', '*'], ['A', '*'], ['A', '*', { tr: 2 }]] });
  add('krabbe', 'Krabbe til middag', 'sorlandet', { bpm: 126, T: { ...FOLK, kick: ['kicksoft', -5] }, P: {
    A: { ch: 'F F C7 C7 C7 C7 F F', kick: 'x...x...x...x...', chop: '..x...x...x...x.', gtr: '..x...x...x...x.', bass: '1...5...1...5...', br: '..x...x...x...x.', clp: '................|............x.x.', acc: 'c5 f5 a5 f5 c6 a5 f5-4 | a5 g5 f5 a5 c5-8 | bb4 e5 g5 e5 bb5 g5 e5-4 | g5 f5 e5 g5 c5-8 | c5 e5 g5 e5 bb5 g5 e5-4 | d5 e5 f5 g5 a5 bb5 g5-4 | a5 f5 c5 f5 a5 c6 a5-4 | f5-4 c5-4 f5-8' },
    B: { ch: 'Bb F C7 F Bb F G7 C7', kick: 'x...x...x...x...', chop: '..x...x...x...x.', gtr: '..x...x...x...x.', bass: '1...5...1...5...', br: '..x...x...x..xx.', fl: 'd5 f5 bb5 f5 d6 bb5 f5-4 | c5 f5 a5 f5 c6 a5 f5-4 | e5 g5 bb5 g5 c6 bb5 g5-4 | a5 g5 f5 g5 a5-8 | d5 f5 bb5 f5 d6 c6 bb5-4 | a5 c6 a5 f5 c5-8 | g5 b5 d6 b5 g5 f5 d5-4 | e5-4 d5-4 c5-8', fid: 'bb4-16 | a4-16 | g4-8 e4-8 | f4-16 | bb4-16 | c5-16 | b4-16 | bb4-16' } },
    F: [['A', 'acc bass'], ['A', '*'], ['B', '*'], ['A', '*'], ['B', '*'], ['A', '*'], ['A', '*', { tr: 5 }], ['B', '*'], ['A', '*']] });

  // ---- Kammerherren: strings for the rich --------------------------------------------------------------------------------------------
  const FINE = { v1: ['violin', -4, -0.2, 0.45], v2: ['strings', -9, 0.15, 0.5, { m: 'c' }], piz: ['pizz', -7, 0.28, 0.35, { m: 'c', len: 0.6 }], vc: ['upright', -3, 0.1, 0.25, { m: 'b' }], pn: ['piano', -9, -0.05, 0.35, { m: 'a' }], fl: ['whistle', -10, 0.1, 0.5] };
  add('hytte-til', 'Adagio for en hytte til', 'kammer', { bpm: 58, T: FINE, P: {
    A: { ch: 'D A Bm F#m G D Em A', v2: HOLD, vc: '1.......5.......', pn: '1.3.5.3.4.3.5.3.', v1: 'f#5-8 e5-4 d5-4 | c#5-12 a4-4 | d5-6 c#5 b4-4 d5-4 | a4-16 | b4-4 d5-4 g5-6 f#5 | f#5-8 d5-8 | e5-4 g5-4 b4-4 e5-4 | c#5-16' },
    B: { ch: 'Bm F#m G D G Em A A7', v2: HOLD, vc: '1.......5.......', pn: '1.3.4.5.6.5.4.3.', v1: 'd5-4 f#5-4 b5-8 | a5-6 g5 f#5-8 | g5-4 b4-4 d5-4 g5-4 | f#5-12 e5-4 | d5-4 b4-4 g5-8 | g5-6 f#5 e5-8 | e5-4 c#5-4 a4-4 a5-4 | g5-8 e5-8' } },
    F: [['A', 'v2 pn'], ['A', '*'], ['B', '*'], ['A', '*'], ['B', '*'], ['A', 'v2 v1']] });
  add('bandtvang', 'Menuett i båndtvang', 'kammer', { bpm: 118, beats: 3, T: FINE, P: {
    A: { ch: 'C G Am Em F C G7 C', piz: '....x...x...', vc: '1...........', v2: H3, v1: 'e5-4 d5 c5 e5 g5 | d5-4 b4-4 g4-4 | c5-4 b4 a4 c5 e5 | b4-4 g4-4 e4-4 | a4 b4 c5 a4 f5-4 | e5 d5 c5 d5 e5-4 | d5-4 f5 e5 d5 b4 | c5-8 r-4' },
    B: { ch: 'G C D7 G Am E7 Am G7', piz: '....x...x...', vc: '1.......5...', v2: H3, fl: 'd5 e5 d5 b4 g5-4 | e5 f5 e5 c5 g5-4 | f#5-4 a5-4 c6-4 | b5-4 g5-4 d5-4 | c6 b5 a5 e5 c5-4 | b5 a5 g#5 e5 b4-4 | a5-4 e5-4 c5-4 | d5-4 f5-4 b4-4', v1: 'b4-12 | c5-12 | a4-12 | b4-12 | e5-12 | e5-12 | c5-12 | b4-12' } },
    F: [['A', 'piz vc v1'], ['A', '*'], ['B', '*'], ['A', '*'], ['B', '*'], ['A', 'piz vc v1'], ['B', '*'], ['A', '*']] });
  add('fradrag', 'Divertimento i skattefradrag', 'kammer', { bpm: 124, T: FINE, P: {
    A: { ch: 'G G D D C G D7 G', piz: 'x...x...x...x...', vc: '1...5...1...5...', v2: '..x...x...x...x.', v1: 'g5 d5 b4 d5 g5 a5 b5-4 | d6-4 b5-4 g5-8 | a5 f#5 d5 f#5 a5 b5 c6-4 | a5-4 f#5-4 d5-8 | e5 g5 c6 g5 e5 g5 c6-4 | b5 a5 g5 b5 d5-8 | c6 a5 f#5 a5 d5 f#5 a5-4 | g5-4 b5-4 g5-8' },
    B: { ch: 'Em Bm C G Am D7 G D7', piz: 'x...x...x...x...', vc: '1.......5.......', v2: HOLD, pn: '1.3.4.3.5.3.4.3.', v1: 'e5-4 g5 f#5 e5-4 b5-4 | d5-4 f#5 e5 d5-8 | c5-4 e5 g5 c6-4 b5-4 | b5-4 a5 g5 d5-8 | a4 c5 e5 a5 g5 e5 c5-4 | a5 f#5 d5 c5 a4-8 | b4 d5 g5 b5 a5 g5 d5-4 | f#5-4 a5-4 d5-8' } },
    F: [['A', '*'], ['A', '*'], ['B', '*'], ['A', '*'], ['B', '*'], ['B', '*', { tr: 2 }], ['A', '*']] });
}
