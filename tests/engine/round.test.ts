import { describe, expect, it } from 'vitest';
import { formatKind, parseKind, parseTiles } from '../../src/core/notation.ts';
import { kindOf } from '../../src/core/tiles.ts';
import { forbiddenAfterCall, isFuriten, keepsWaitAfterKan } from '../../src/engine/legal.ts';
import { notenPayment } from '../../src/engine/round.ts';
import { river, Table } from './table.ts';

/** 5s-8s 待ちの平和．席を分けて同時に使えるよう，牌の重ならない2組を用意する */
const PINFU_A = '123567m345p67s99s';
const PINFU_B = '345m123567p67s99s';
/** ドラが手に絡まない表示牌(ドラは北) */
const NO_DORA = { dora: '3z', ura: '3z' };
const handOf = (t: Table, seat: 0 | 1 | 2 | 3) => t.r.players[seat].hand.map((x) => formatKind(kindOf(x)));

describe('和了と点数の移動', () => {
  it('ロン，2本場，供託1本', () => {
    const t = new Table({ hands: ['', PINFU_A], draws: '8s', ...NO_DORA }, { honba: 2, deposits: 1 });
    t.discard(0, '8s', { 1: 'ron' });
    // 平和1000 + 2本場600 + 供託1000
    expect(t.win.deltas).toEqual([-1600, 2600, 0, 0]);
    expect(t.r.deposits).toBe(0);
  });
  it('ダブロンは，放銃者の下家に近い人だけが本場と供託を受け取る', () => {
    const t = new Table({ hands: ['', PINFU_A, PINFU_B], draws: '8s', ...NO_DORA }, { honba: 1, deposits: 1 });
    t.discard(0, '8s', { 1: 'ron', 2: 'ron' });
    expect(t.win.wins.map((w) => w.seat)).toEqual([1, 2]);
    // 席1: 1000+300+1000．席2: 1000のみ．席0: 1300+1000
    expect(t.r.scores).toEqual([25000 - 2300, 25000 + 2300, 25000 + 1000, 25000]);
  });
  it('放銃者が席2なら，席3が席1より優先', () => {
    const t = new Table({ hands: ['', PINFU_A, '', PINFU_B], draws: '1z2z8s', ...NO_DORA }, { honba: 1 });
    t.discard(0, '1z').discard(1, '2z').discard(2, '8s', { 1: 'ron', 3: 'ron' });
    expect(t.win.deltas).toEqual([0, 1000, -2300, 1300]);
  });
  it('三家和は流局．点数も供託も動かない', () => {
    const t = new Table({ hands: ['', PINFU_A, PINFU_B, '234m234p67s11z777z'], draws: '8s' }, { deposits: 1 });
    t.discard(0, '8s', { 1: 'ron', 2: 'ron', 3: 'ron' });
    expect(t.result).toEqual({ type: 'abort', reason: '三家和', deltas: [0, 0, 0, 0] });
    expect(t.r.deposits).toBe(1);
  });
  it('海底摸月と河底撈魚', () => {
    const last = (rig: ConstructorParameters<typeof Table>[0]) => new Table(rig).patch({ drawCount: 70, interrupted: true });
    expect(last({ hands: [PINFU_A], draws: '8s' }).do(0, 'tsumo').yaku()).toContain('海底摸月');
    const t = last({ hands: ['', PINFU_A, '88s'], draws: '8s' }).put(0, '8s');
    expect(t.types(2)).toEqual([]); // 最後の捨て牌はポンできない
    expect(t.reply({ 1: 'ron' }).yaku()).toContain('河底撈魚');
  });
  it('天和と地和．鳴きが入ると地和は消える', () => {
    expect(new Table({ hands: [PINFU_A], draws: '8s' }).do(0, 'tsumo').yaku()).toEqual(['天和']);
    const rig = { hands: ['', PINFU_A, '', '11z'], draws: '1z8s' };
    expect(new Table(rig).discard(0, '1z').do(1, 'tsumo').yaku()).toEqual(['地和']);
    const called = new Table({ hands: ['1z', PINFU_A, '', '11z9m'], draws: '9p2z8s' });
    called.discard(0, '1z', { 3: 'pon' }).discard(3, '9m').discard(0, '9p').do(1, 'tsumo');
    expect(called.yaku().sort()).toEqual(['平和', '門前清自摸和'].sort());
  });
});

describe('リーチ', () => {
  it('ロンされなければ1000点を供託する．最初の打牌なら両立直', () => {
    const t = new Table({ hands: [PINFU_A], draws: '1z' }).riichi(0, '1z');
    expect(t.r.scores[0]).toBe(24000);
    expect(t.r.deposits).toBe(1);
    expect(t.r.players[0]).toMatchObject({ riichi: 'double', ippatsu: true });
  });
  it('一発で和了', () => {
    const t = new Table({ hands: [PINFU_A], draws: '1z8s', ...NO_DORA }).riichi(0, '1z').discard(1, '8s', { 0: 'ron' });
    expect(t.yaku().sort()).toEqual(['両立直', '一発', '平和'].sort());
    // 30符4翻の親 11600 + 自分の供託 1000
    expect(t.win.deltas).toEqual([12600, -11600, 0, 0]);
  });
  it('宣言牌でロンされたら供託を出さない', () => {
    const t = new Table({ hands: [PINFU_A, '1133m1177p22s1z55z'], draws: '1z', ...NO_DORA });
    t.riichi(0, '1z', { 1: 'ron' });
    expect(t.win.deltas).toEqual([-1600, 1600, 0, 0]);
    expect(t.r.deposits).toBe(0);
  });
  it('鳴きが入ると一発は消える', () => {
    const t = new Table({ hands: [PINFU_A, '', '99p8s'], draws: '1z9p', ...NO_DORA });
    t.riichi(0, '1z').discard(1, '9p', { 2: 'pon' }).discard(2, '8s', { 0: 'ron' });
    expect(t.yaku().sort()).toEqual(['両立直', '平和'].sort());
  });
  it('宣言できない条件: 1000点未満，山の残りが3枚以下，鳴いている', () => {
    const rig = { hands: [PINFU_A], draws: '1z' };
    expect(new Table(rig).types(0)).toContain('riichi');
    expect(new Table(rig, { scores: [900, 33100, 33000, 33000] }).types(0)).not.toContain('riichi');
    expect(new Table(rig, { scores: [1000, 33000, 33000, 33000] }).types(0)).toContain('riichi');
    expect(new Table(rig).patch({ drawCount: 66 }).types(0)).toContain('riichi'); // 残り4枚
    expect(new Table(rig).patch({ drawCount: 67 }).types(0)).not.toContain('riichi'); // 残り3枚
  });
  it('リーチ後は引いた牌しか捨てられず，鳴けない', () => {
    const t = new Table({ hands: [PINFU_A], draws: '1z9m9p9s2z' }).riichi(0, '1z').discard(1, '9m');
    t.discard(2, '9p').put(3, '9s');
    // 99s を持っていてもポンは選べず，だれの返答も待たずに席0のツモへ進む
    expect(t.r.players[3].river[0].calledBy).toBeNull();
    expect(t.r.phase).toMatchObject({ type: 'turn', seat: 0 });
    expect(t.actions(0)).toHaveLength(1);
    expect(t.types(0)).toEqual(['discard']);
  });
});

describe('鳴き', () => {
  it('チーは上家からだけ', () => {
    const t = new Table({ hands: ['', '46p', '46p'], draws: '5p' }).put(0, '5p');
    expect(t.types(1)).toContain('chi');
    expect(t.types(2)).not.toContain('chi');
  });
  it('ポンはチーに優先し，ロンは両方に優先する', () => {
    const rig = { hands: ['', '79s', '88s', PINFU_A], draws: '8s' };
    const pon = new Table(rig).discard(0, '8s', { 1: 'chi', 2: 'pon' });
    expect(pon.r.phase).toMatchObject({ type: 'afterCall', seat: 2 });
    expect(pon.r.players[0].river[0].calledBy).toBe(2);
    const ron = new Table(rig).discard(0, '8s', { 1: 'chi', 2: 'pon', 3: 'ron' });
    expect(ron.win.wins[0].seat).toBe(3);
  });
  it('全員の返答がそろうまで，鳴きは確定しない', () => {
    const t = new Table({ hands: ['', '79s', '88s', PINFU_A], draws: '8s' }).put(0, '8s').do(1, 'chi');
    expect(t.r.phase.type).toBe('reaction');
    expect(t.types(1)).toEqual([]);
  });
  it('赤5を含む鳴き方は別の選択肢になる', () => {
    const t = new Table({ hands: ['', '4056p111222333z'], draws: '3p' }).put(0, '3p');
    expect(t.actions(1).filter((a) => a.type === 'chi')).toHaveLength(2);
  });
  it('合法手にない行動は拒否する', () => {
    const t = new Table({ hands: ['', '', '46p'], draws: '5p' }).put(0, '5p');
    expect(() => t.act(2, { type: 'chi', tiles: [48, 56] })).toThrow();
    expect(() => t.act(0, { type: 'discard', tile: 0 })).toThrow();
  });

  describe('食い替えの禁止', () => {
    const forbidden = (called: string, own: string) =>
      forbiddenAfterCall(parseKind(called), parseTiles(own).map(kindOf)).map(formatKind);
    it.each([
      ['1m', '23m', ['1m', '4m']], ['4m', '23m', ['4m', '1m']], ['2m', '13m', ['2m']],
      ['7m', '89m', ['7m']], ['9m', '78m', ['9m', '6m']], ['3m', '12m', ['3m']], ['5z', '55z', ['5z']],
    ] as const)('%s を %s で鳴くと %s を捨てられない', (called, own, result) => {
      expect(forbidden(called, own)).toEqual(result);
    });
    it('実際の合法手から除かれる', () => {
      const t = new Table({ hands: ['', '12349m'], draws: '1m' }).put(0, '1m');
      const chi = t.actions(1).find((a) => a.type === 'chi')!;
      t.act(1, chi).reply();
      const kinds = t.actions(1).map((a) => (a.type === 'discard' ? formatKind(kindOf(a.tile)) : a.type));
      expect(kinds).toContain('9m');
      expect(kinds).not.toContain('1m');
      expect(kinds).not.toContain('4m');
    });
    it('捨てられる牌がなくなる鳴きは選べない', () => {
      const t = new Table({ draws: '1m' });
      const three = ['222p', '333p', '444p'].map((x) => ({ type: 'pon' as const, tiles: parseTiles(x), from: 0 as const, calledTile: null }));
      const hand = (text: string) => ({ 1: { hand: parseTiles(text), melds: three } });
      expect(new Table({ draws: '1m' }).patch({}, hand('2349m')).put(0, '1m').types(1)).toContain('chi');
      expect(t.patch({}, hand('1234m')).put(0, '1m').types(1)).not.toContain('chi');
    });
  });
});

describe('フリテン', () => {
  it('同巡の見逃し．自分が次に捨てると解消する', () => {
    const t = new Table({ hands: ['', PINFU_A], draws: '1z2z8s5s8s3z5s' });
    t.discard(0, '1z').discard(1, '2z').discard(2, '8s'); // 席1は見逃す
    expect(t.put(3, '5s').types(1)).not.toContain('ron');
    t.reply();
    expect(t.put(0, '8s').types(1)).not.toContain('ron');
    t.reply().discard(1, '3z');
    expect(t.put(2, '5s').types(1)).toContain('ron');
  });
  it('役がなくてロンできない牌でも，同巡のフリテンになる', () => {
    const t = new Table({ hands: ['', '1235679m345p789s'], draws: '9m' }).put(0, '9m');
    expect(t.types(1)).not.toContain('ron');
    t.reply();
    expect(t.r.players[1].missedThisTurn).toBe(true);
  });
  it('リーチ後の見逃しは局の終わりまで続く．ツモ和了はできる', () => {
    const t = new Table({ hands: [PINFU_A], draws: '1z8s1z2z9m5s1p2p8s' });
    t.riichi(0, '1z').discard(1, '8s').discard(2, '1z').discard(3, '2z').discard(0, '9m');
    expect(t.put(1, '5s').types(0)).not.toContain('ron');
    t.reply().discard(2, '1p').discard(3, '2p');
    expect(t.types(0)).toContain('tsumo');
  });
  it('鳴かれて河からなくなった牌でもフリテン', () => {
    const t = new Table({ hands: ['123567m345p6789s', '', '88s'], draws: '9s' });
    t.discard(0, '8s', { 2: 'pon' });
    expect(isFuriten(t.r, 0)).toBe(true);
  });
  it('待ちの片方を捨てていれば，もう片方でもロンできない', () => {
    const t = new Table({ hands: ['123567m345p5679s', ''], draws: '9s8s' }).discard(0, '5s');
    expect(t.put(1, '8s').types(0)).not.toContain('ron');
  });
});

describe('槓', () => {
  it('暗槓の槓ドラはすぐ，大明槓は次の打牌の直前にめくる', () => {
    const ankan = new Table({ hands: ['1111m'] }).do(0, 'ankan');
    expect(ankan.r.doraCount).toBe(2);
    const open = new Table({ hands: ['', '555z9m'], draws: '5z' }).discard(0, '5z', { 1: 'daiminkan' });
    expect(open.r.phase).toMatchObject({ type: 'turn', seat: 1, rinshan: true });
    expect(open.r.doraCount).toBe(1);
    open.put(1, '9m');
    expect(open.r.doraCount).toBe(2);
  });
  it('大明槓の嶺上開花には，新しい槓ドラが乗らない', () => {
    // 2枚目の表示牌 4z はドラ1z を示すが，まだめくられていない
    const t = new Table({ hands: ['', '555z11z234m67s999p'], draws: '5z', rinshan: '8s', dora: '3z4z' });
    t.discard(0, '5z', { 1: 'daiminkan' }).do(1, 'tsumo');
    expect(t.yaku().sort()).toEqual(['嶺上開花', '役牌 白'].sort());
    expect(t.win.wins[0].result.dora.dora).toBe(0);
  });
  it('大明槓に続けて暗槓すると，暗槓の前に1枚，暗槓で1枚めくる', () => {
    const t = new Table({ hands: ['', '555z1111m'], draws: '5z' }).discard(0, '5z', { 1: 'daiminkan' }).do(1, 'ankan');
    expect(t.r.doraCount).toBe(3);
  });
  it('槍槓．加槓は成立せず，槓ドラもめくらない', () => {
    const t = new Table({ hands: ['', '88s1z', PINFU_A], draws: '8s2z3z4z8s', ...NO_DORA });
    t.discard(0, '8s', { 1: 'pon' }).discard(1, '1z').discard(2, '2z').discard(3, '3z').discard(0, '4z');
    t.do(1, 'kakan');
    expect(t.types(2)).toEqual(['ron', 'pass']);
    t.reply({ 2: 'ron' });
    expect(t.yaku().sort()).toEqual(['槍槓', '平和'].sort());
    expect(t.win.loser).toBe(1);
    expect(t.r.doraCount).toBe(1);
  });
  it('槍槓されなければ嶺上牌を引く', () => {
    const t = new Table({ hands: ['', '88s1z', PINFU_A], draws: '8s2z3z4z8s' });
    t.discard(0, '8s', { 1: 'pon' }).discard(1, '1z').discard(2, '2z').discard(3, '3z').discard(0, '4z');
    t.do(1, 'kakan').reply();
    expect(t.r.phase).toMatchObject({ type: 'turn', seat: 1, rinshan: true });
    expect(t.r.players[1].melds[0].type).toBe('kakan');
    expect(t.r.pendingDora).toBe(1);
  });
  it('山の最後の牌では槓ができない', () => {
    const t = new Table({ hands: ['1111m'] });
    expect(t.patch({ drawCount: 69 }).types(0)).toContain('ankan');
    expect(new Table({ hands: ['1111m'] }).patch({ drawCount: 70 }).types(0)).not.toContain('ankan');
  });
  it('槓をすると，ツモれる残り枚数が1減る', () => {
    const t = new Table({ hands: ['1111m'] }).do(0, 'ankan').do(0, 'discard').reply();
    // 70枚から，親のツモ1，槓による減少1，南家のツモ1
    expect(70 - t.r.drawCount - t.r.kanCount).toBe(67);
  });

  describe('リーチ後の暗槓', () => {
    const allowed = (before: string, drawn: string) => {
      const hand = parseTiles(before + drawn);
      return keepsWaitAfterKan(hand, [], hand[13], kindOf(hand[13]));
    };
    it('待ちも面子の構成も変わらなければ可', () => expect(allowed('111456m789p23s99s', '1m')).toBe(true));
    it('待ちが変わるなら不可', () => {
      // 33345m は 333+45(3m,6m待ち)とも 33+345 とも読める．槓をすると待ちが減る
      expect(allowed('33345m456p789s22z', '3m')).toBe(false);
    });
    it('待ちが同じでも，面子の構成が変わるなら不可', () => {
      // 222333444m は 234m 3つとも読める
      expect(allowed('222333444m78p11z', '2m')).toBe(false);
    });
    it('引いた牌以外での槓(送り槓)は不可', () => {
      const hand = parseTiles('1111m456m789p23s9s' + '9s');
      expect(keepsWaitAfterKan(hand, [], hand[13], parseKind('1m'))).toBe(false);
    });
  });
});

describe('途中流局', () => {
  it('九種九牌．鳴きが入っていれば選べない', () => {
    const rig = { hands: ['19m19p19s123z2345m'], draws: '5p' };
    const t = new Table(rig);
    expect(new Table(rig).patch({ interrupted: true }).types(0)).not.toContain('nineTerminals');
    expect(t.do(0, 'nineTerminals').result).toMatchObject({ type: 'abort', reason: '九種九牌' });
    expect(new Table({ hands: ['19m19p19s12z23456m'], draws: '5p' }).types(0)).not.toContain('nineTerminals'); // 8種
  });
  it('四風連打', () => {
    const t = new Table({ draws: '4z4z4z4z' });
    for (const s of [0, 1, 2, 3] as const) t.discard(s, '4z');
    expect(t.result).toMatchObject({ type: 'abort', reason: '四風連打' });
  });
  it('違う風牌なら続行', () => {
    const t = new Table({ draws: '4z4z4z3z' });
    for (const s of [0, 1, 2] as const) t.discard(s, '4z');
    expect(t.discard(3, '3z').r.phase.type).toBe('turn');
  });
  const four = [PINFU_A, PINFU_B, '23789m789p234s11z', '456m45678p345s22z'];
  it('四家立直．4人目の供託も場に残る', () => {
    const t = new Table({ hands: four, draws: '3z4z5z6z' });
    t.riichi(0, '3z').riichi(1, '4z').riichi(2, '5z').riichi(3, '6z');
    expect(t.result).toMatchObject({ type: 'abort', reason: '四家立直' });
    expect(t.r.deposits).toBe(4);
    expect(t.r.scores).toEqual([24000, 24000, 24000, 24000]);
  });
  it('4人目の宣言牌がロンされれば和了になる', () => {
    const t = new Table({ hands: four, draws: '3z4z5z8s', ...NO_DORA });
    t.riichi(0, '3z').riichi(1, '4z').riichi(2, '5z').riichi(3, '8s', { 0: 'ron' });
    expect(t.win.wins[0].seat).toBe(0);
    // 両立直2+一発1+平和1=30符4翻の親 11600．供託は先の3人分だけ
    expect(t.win.deltas).toEqual([14600, 0, 0, -11600]);
    expect(t.r.scores).toEqual([38600, 24000, 24000, 13400]);
  });
  it('四槓散了(2人で4回)．4回目の後の打牌で成立', () => {
    const t = new Table({ hands: ['1111m2222m', '3333m4444m'] });
    t.do(0, 'ankan').do(0, 'ankan').do(0, 'discard').reply();
    t.do(1, 'ankan').do(1, 'ankan');
    expect(t.r.phase.type).toBe('turn');
    t.do(1, 'discard').reply();
    expect(t.result).toMatchObject({ type: 'abort', reason: '四槓散了' });
  });
  it('1人で4回なら続行し，だれも5回目の槓はできない', () => {
    const t = new Table({ hands: ['1111m2222m3333m4m', '9999s'], draws: '4m', rinshan: '44m8p9p' });
    for (let i = 0; i < 4; i++) t.do(0, 'ankan');
    t.discard(0, '8p');
    expect(t.r.phase).toMatchObject({ type: 'turn', seat: 1 });
    expect(t.types(1)).not.toContain('ankan');
  });
});

describe('責任払い', () => {
  it('大三元の3つ目を鳴かせた人が，ツモの全額を払う', () => {
    const t = new Table({ hands: ['', '556677z23m99s789p'], draws: '5z6z7z9m8m9m1m' });
    t.discard(0, '5z', { 1: 'pon' }).discard(1, '7p');
    t.discard(2, '6z', { 1: 'pon' }).discard(1, '8p');
    t.discard(2, '7z', { 1: 'pon' }).discard(1, '9p');
    t.discard(2, '9m').discard(3, '8m').discard(0, '9m').do(1, 'tsumo');
    expect(t.yaku()).toEqual(['大三元']);
    expect(t.win.wins[0].liable).toBe(2);
    expect(t.win.deltas).toEqual([0, 32000, -32000, 0]);
  });
  it('大四喜の4つ目を鳴かせた人と，放銃者で折半', () => {
    const t = new Table({ hands: ['', '11223344z5m999p1s'], draws: '1z2z3z4z9m8m5m' });
    t.discard(0, '1z', { 1: 'pon' }).discard(1, '9p');
    t.discard(2, '2z', { 1: 'pon' }).discard(1, '9p');
    t.discard(2, '3z', { 1: 'pon' }).discard(1, '9p');
    t.discard(2, '4z', { 1: 'pon' }).discard(1, '1s');
    t.discard(2, '9m').discard(3, '8m').discard(0, '5m', { 1: 'ron' });
    expect(t.yaku()).toEqual(['大四喜']);
    expect(t.win.deltas).toEqual([-16000, 32000, -16000, 0]);
  });
});

describe('荒牌流局', () => {
  const NOTEN = '147m258p148s1234z';
  const last = (hands: string[], rivers: ReturnType<typeof river>[]) =>
    new Table({ hands, draws: '9m' }).patch(
      { drawCount: 70, interrupted: true },
      { 0: { river: rivers[0] }, 1: { river: rivers[1] }, 2: { river: rivers[2] }, 3: { river: rivers[3] } },
    );
  const plain = river('5m');

  it('テンパイ2人なら1500点ずつ', () => {
    const t = last([NOTEN, PINFU_A, PINFU_B, ''], [plain, plain, plain, plain]).discard(0, '9m');
    const tenpai = t.result.type === 'exhaustive' ? t.result.tenpaiHands.map((h) => h !== null) : [];
    expect(tenpai).toEqual([false, true, true, false]);
    expect(t.result.deltas).toEqual([-1500, 1500, 1500, -1500]);
    expect(handOf(t, 1)).toHaveLength(13);
  });
  it.each([
    [[false, false, false, false], [0, 0, 0, 0]],
    [[true, false, false, false], [3000, -1000, -1000, -1000]],
    [[true, true, true, false], [1000, 1000, 1000, -3000]],
    [[true, true, true, true], [0, 0, 0, 0]],
  ])('ノーテン罰符 %j', (tenpai, deltas) => expect(notenPayment(tenpai)).toEqual(deltas));

  it('流し満貫は満貫ツモの支払い．ノーテン罰符はなく，供託は残る', () => {
    const t = last([NOTEN, PINFU_A], [plain, river('19m1z'), plain, plain]).patch({ deposits: 1, honba: 2 } as never);
    t.discard(0, '9m');
    expect(t.result).toMatchObject({ type: 'exhaustive', nagashi: [1], deltas: [-4000, 8000, -2000, -2000] });
    expect(t.r.deposits).toBe(1);
  });
  it('么九牌だけを捨てても，鳴かれていれば流し満貫にならない', () => {
    const t = last([NOTEN], [plain, river('19m1z', 2), plain, plain]).discard(0, '9m');
    expect(t.result).toMatchObject({ nagashi: [] });
  });
});
