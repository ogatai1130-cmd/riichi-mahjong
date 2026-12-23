/**
 * 手計算で正解を求めた和了の例．
 * 期待値は実装を動かす前に手で計算した．calc にその過程を書く．
 * 不一致が出たときは実装と手計算の両方を見直し，無断で期待値を変えないこと．
 *
 * 表記: hand は和了牌を除いた手の内．m=萬子 p=筒子 s=索子，z=1東2南3西4北5白6發7中，0=赤5．
 * 指定のないときは東場の南家(子)，ドラ表示なし．
 */
import type { MeldText } from '../helpers.ts';

export interface ScoreCase {
  readonly group: '符' | '高点法' | '役の複合' | 'ドラと上限' | '役満';
  readonly title: string;
  readonly hand: string;
  readonly melds?: readonly MeldText[];
  readonly win: string;
  readonly by: 'ron' | 'tsumo';
  readonly seat?: '東' | '南' | '西' | '北';
  readonly round?: '東' | '南';
  readonly riichi?: 'riichi' | 'double';
  readonly flags?: readonly ('ippatsu' | 'rinshan' | 'chankan' | 'lastTile' | 'firstDraw')[];
  readonly dora?: string;
  readonly ura?: string;
  readonly calc: string;
  readonly expect: {
    /** 役と翻数．役満は翻数 0 */
    readonly yaku: Readonly<Record<string, number>>;
    readonly doraHan?: number;
    readonly fu?: number;
    readonly limit?: string;
    /** ロンは放銃者の支払い．ツモは [子, 親]，親のツモは [子] */
    readonly pay: number | readonly [number] | readonly [number, number];
  };
}

export const SCORE_CASES: readonly ScoreCase[] = [
  // ───────── 符 ─────────
  {
    group: '符', title: '平和ツモは20符', hand: '123567m345p67s99s', win: '8s', by: 'tsumo',
    calc: '副底20のみ(平和のツモ符は付けない)=20符．平和1+門前ツモ1=2翻．20×2⁴=320．子320→400，親640→700',
    expect: { yaku: { 平和: 1, 門前清自摸和: 1 }, fu: 20, pay: [400, 700] },
  },
  {
    group: '符', title: '平和ロンは30符', hand: '123567m345p67s99s', win: '8s', by: 'ron',
    calc: '副底20+門前ロン10=30符．1翻．30×2³=240．×4=960→1000',
    expect: { yaku: { 平和: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '符', title: '平和，断么九，リーチのツモ(20符4翻)', hand: '234567m345p67s22s', win: '8s', by: 'tsumo', riichi: 'riichi',
    calc: '20符．リーチ1+ツモ1+平和1+断么九1=4翻．20×2⁶=1280．子1280→1300，親2560→2600',
    expect: { yaku: { 立直: 1, 門前清自摸和: 1, 平和: 1, 断么九: 1 }, fu: 20, pay: [1300, 2600] },
  },
  {
    group: '符', title: '七対子ロンは25符2翻', hand: '1133m5577p22s11z5z', win: '5z', by: 'ron',
    calc: '25符は切り上げない．25×2⁴=400．×4=1600',
    expect: { yaku: { 七対子: 2 }, fu: 25, pay: 1600 },
  },
  {
    group: '符', title: '七対子ツモは25符3翻', hand: '1133m5577p22s11z5z', win: '5z', by: 'tsumo',
    calc: '七対子にはツモの2符も付かない．七対子2+ツモ1=3翻．25×2⁵=800．子800，親1600',
    expect: { yaku: { 七対子: 2, 門前清自摸和: 1 }, fu: 25, pay: [800, 1600] },
  },
  {
    group: '符', title: '喰い平和形のロンは30符', hand: '567m345p67s22s', melds: ['chi 234m'], win: '8s', by: 'ron',
    calc: '符は副底20だけだが，鳴いた手のロンは30符とする．断么九1翻．240×4=960→1000',
    expect: { yaku: { 断么九: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '符', title: '喰い平和形のツモは22→30符', hand: '567m345p67s22s', melds: ['chi 234m'], win: '8s', by: 'tsumo',
    calc: '副底20+ツモ2=22→30符．断么九1翻．30×2³=240．子240→300，親480→500',
    expect: { yaku: { 断么九: 1 }, fu: 30, pay: [300, 500] },
  },
  {
    group: '符', title: '嵌張待ち', hand: '123m456p78957s99p', win: '6s', by: 'ron', riichi: 'riichi',
    calc: '副底20+門前ロン10+嵌張2=32→40符．リーチ1翻．40×2³=320．×4=1280→1300',
    expect: { yaku: { 立直: 1 }, fu: 40, pay: 1300 },
  },
  {
    group: '符', title: '辺張待ち', hand: '12m456789p567s99s', win: '3m', by: 'ron', riichi: 'riichi',
    calc: '12mに3m=辺張．20+10+2=32→40符．リーチ1翻．1280→1300',
    expect: { yaku: { 立直: 1 }, fu: 40, pay: 1300 },
  },
  {
    group: '符', title: 'シャンポンのロンは明刻(三暗刻が消える)', hand: '222345m444p66s88s', win: '6s', by: 'ron',
    calc: '副底20+門前ロン10+222m暗刻4+444p暗刻4+666s明刻2=40符．断么九1翻．320×4=1280→1300',
    expect: { yaku: { 断么九: 1 }, fu: 40, pay: 1300 },
  },
  {
    group: '符', title: 'シャンポンのツモは暗刻(三暗刻が付く)', hand: '222345m444p66s88s', win: '6s', by: 'tsumo',
    calc: '副底20+暗刻4×3+ツモ2=34→40符．断么九1+ツモ1+三暗刻2=4翻．40×2⁶=2560>2000で満貫．子2000，親4000',
    expect: { yaku: { 断么九: 1, 門前清自摸和: 1, 三暗刻: 2 }, fu: 40, limit: '満貫', pay: [2000, 4000] },
  },
  {
    group: '符', title: '連風牌の雀頭は4符(東場の東家)', hand: '123789m444p57s11z', win: '6s', by: 'tsumo', seat: '東', riichi: 'riichi',
    calc: '副底20+444p暗刻4+場風の雀頭2+自風の雀頭2+嵌張2+ツモ2=32→40符．2翻．40×2⁴=640．親なので子は各1280→1300．(雀頭が2符なら30符で1000になる)',
    expect: { yaku: { 立直: 1, 門前清自摸和: 1 }, fu: 40, pay: [1300] },
  },
  {
    group: '符', title: '場風だけの雀頭は2符(東場の南家)', hand: '123789m444p57s11z', win: '6s', by: 'tsumo', riichi: 'riichi',
    calc: '20+4+場風の雀頭2+嵌張2+ツモ2=30符．2翻．30×2⁴=480．子480→500，親960→1000',
    expect: { yaku: { 立直: 1, 門前清自摸和: 1 }, fu: 30, pay: [500, 1000] },
  },
  {
    group: '符', title: '么九牌の暗槓2つで100符', hand: '234678p5s', melds: ['ankan 1111m', 'ankan 4444z'], win: '5s', by: 'ron', riichi: 'riichi',
    calc: '副底20+門前ロン10+1m暗槓32+北暗槓32+単騎2=96→100符．暗槓だけなら門前．リーチ1翻．100×2³=800．×4=3200',
    expect: { yaku: { 立直: 1 }, fu: 100, pay: 3200 },
  },
  {
    group: '符', title: '同じ手のツモは90符', hand: '234678p5s', melds: ['ankan 1111m', 'ankan 4444z'], win: '5s', by: 'tsumo', riichi: 'riichi',
    calc: '20+32+32+単騎2+ツモ2=88→90符．2翻．90×2⁴=1440．子1440→1500，親2880→2900',
    expect: { yaku: { 立直: 1, 門前清自摸和: 1 }, fu: 90, pay: [1500, 2900] },
  },
  {
    group: '符', title: '中張牌の明槓は8符', hand: '567m345p67s88p', melds: ['daiminkan 2222s'], win: '8s', by: 'ron',
    calc: '20+中張牌の明槓8=28→30符．断么九1翻．960→1000',
    expect: { yaku: { 断么九: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '符', title: '役牌の加槓は16符', hand: '567m345p67s88p', melds: ['kakan 5555z'], win: '8s', by: 'ron',
    calc: '20+么九牌の明槓16=36→40符．白1翻．320×4=1280→1300',
    expect: { yaku: { '役牌 白': 1 }, fu: 40, pay: 1300 },
  },
  {
    group: '符', title: '中張牌の暗槓は16符', hand: '567m345p67s88p', melds: ['ankan 2222s'], win: '8s', by: 'ron',
    calc: '20+門前ロン10+中張牌の暗槓16=46→50符．断么九1翻．50×2³=400．×4=1600',
    expect: { yaku: { 断么九: 1 }, fu: 50, pay: 1600 },
  },
  {
    group: '符', title: '嶺上開花にもツモ符が付く', hand: '567m345p67s88p', melds: ['daiminkan 2222s'], win: '8s', by: 'tsumo', flags: ['rinshan'],
    calc: '20+明槓8+ツモ2=30符．断么九1+嶺上開花1=2翻(鳴いているので門前ツモは付かない)．480．子500，親960→1000',
    expect: { yaku: { 断么九: 1, 嶺上開花: 1 }, fu: 30, pay: [500, 1000] },
  },
  {
    group: '符', title: '30符4翻は切り上げず7700', hand: '234567m345p67s22s', win: '8s', by: 'ron', riichi: 'riichi', flags: ['ippatsu'],
    calc: '30符．リーチ1+一発1+平和1+断么九1=4翻．30×2⁶=1920．×4=7680→7700',
    expect: { yaku: { 立直: 1, 一発: 1, 平和: 1, 断么九: 1 }, fu: 30, pay: 7700 },
  },
  {
    group: '符', title: '親の30符4翻は11600', hand: '234567m345p67s22s', win: '8s', by: 'ron', seat: '東', riichi: 'riichi', flags: ['ippatsu'],
    calc: '基本点1920．親のロンは×6=11520→11600',
    expect: { yaku: { 立直: 1, 一発: 1, 平和: 1, 断么九: 1 }, fu: 30, pay: 11600 },
  },

  // ───────── 高点法 ─────────
  {
    group: '高点法', title: '両面と単騎の両方に読める手は平和をとる', hand: '1123m456p234678s', win: '1m', by: 'ron', riichi: 'riichi',
    calc: '11+123と読む．和了牌を123の1と見れば23mの両面で平和，雀頭と見れば単騎．平和: 30符2翻=480×4=1920→2000．単騎: 40符1翻=1300．高い方の2000',
    expect: { yaku: { 立直: 1, 平和: 1 }, fu: 30, pay: 2000 },
  },
  {
    group: '高点法', title: '平和にならないときは単騎の2符をとる', hand: '1123m456p999p234s', win: '1m', by: 'tsumo', riichi: 'riichi',
    calc: '20+999p暗刻8+ツモ2=30．単騎と読めば+2=32→40符．2翻．40×2⁴=640．子640→700，親1280→1300',
    expect: { yaku: { 立直: 1, 門前清自摸和: 1 }, fu: 40, pay: [700, 1300] },
  },
  {
    group: '高点法', title: '222333444は順子3つより刻子3つが高い(ロン)', hand: '222333444m55p67s', win: '8s', by: 'ron',
    calc: '刻子: 20+10+暗刻4×3=42→50符，三暗刻2+断么九1=3翻，50×2⁵=1600×4=6400．順子: 平和1+一盃口1+断么九1=3翻30符=3900．高い方の6400',
    expect: { yaku: { 三暗刻: 2, 断么九: 1 }, fu: 50, pay: 6400 },
  },
  {
    group: '高点法', title: '二盃口は七対子より優先', hand: '112233m778899p5s', win: '5s', by: 'ron',
    calc: '二盃口: 20+10+単騎2=32→40符3翻，40×2⁵=1280×4=5120→5200．七対子: 25符2翻=1600．高い方の5200',
    expect: { yaku: { 二盃口: 3 }, fu: 40, pay: 5200 },
  },

  {
    group: '高点法', title: '数え役満と四暗刻が同点なら四暗刻とする', hand: '1113377788899s', win: '9s', by: 'tsumo', riichi: 'riichi', dora: '66s',
    calc: '順子で読む: 清一色6+一盃口1+リーチ1+ツモ1+ドラ7s 3枚×2=15翻で数え役満．刻子で読む: 四暗刻．どちらも基本点8000なので，本来の役満の名前を採用',
    expect: { yaku: { 四暗刻: 0 }, limit: '役満', pay: [8000, 16000] },
  },

  // ───────── 役の複合 ─────────
  {
    group: '役の複合', title: '混一色+白+自風(鳴き)', hand: '456m99m22z', melds: ['pon 555z', 'chi 123m'], win: '2z', by: 'ron',
    calc: '20+白の明刻4+南の明刻4(シャンポンのロン)=28→30符．白1+自風1+混一色(鳴き)2=4翻．1920×4=7680→7700',
    expect: { yaku: { '役牌 白': 1, 自風牌: 1, 混一色: 2 }, fu: 30, pay: 7700 },
  },
  {
    group: '役の複合', title: '東場の東家の東は場風と自風で2翻', hand: '234m678p34s99s', melds: ['pon 111z'], win: '5s', by: 'ron', seat: '東',
    calc: '20+東の明刻4=24→30符．場風1+自風1=2翻．30×2⁴=480．親×6=2880→2900',
    expect: { yaku: { 場風牌: 1, 自風牌: 1 }, fu: 30, pay: 2900 },
  },
  {
    group: '役の複合', title: '清一色(鳴き)は5翻', hand: '66678p22p', melds: ['chi 123p', 'chi 345p'], win: '9p', by: 'ron',
    calc: '鳴いた清一色5翻だけで満貫．2000×4=8000',
    expect: { yaku: { 清一色: 5 }, limit: '満貫', pay: 8000 },
  },
  {
    group: '役の複合', title: '純全帯么九+三色同順+リーチ', hand: '123789m123p99p12s', win: '3s', by: 'ron', riichi: 'riichi',
    calc: '純全帯么九3+三色同順2+リーチ1=6翻で跳満(辺張なので平和なし)．3000×4=12000',
    expect: { yaku: { 純全帯么九: 3, 三色同順: 2, 立直: 1 }, limit: '跳満', pay: 12000 },
  },
  {
    group: '役の複合', title: '混全帯么九(鳴き)', hand: '789m123p44z79s', melds: ['chi 123m'], win: '8s', by: 'ron',
    calc: '20+嵌張2=22→30符(北は役牌でない)．混全帯么九(鳴き)1翻．240×4=960→1000',
    expect: { yaku: { 混全帯么九: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '役の複合', title: '混老頭+対々和', hand: '444z9s', melds: ['pon 111m', 'pon 999p', 'pon 111s'], win: '9s', by: 'ron',
    calc: '20+明刻4×3+北の暗刻8+単騎2=42→50符．混老頭2+対々和2=4翻．50×2⁶=3200>2000で満貫8000',
    expect: { yaku: { 混老頭: 2, 対々和: 2 }, fu: 50, limit: '満貫', pay: 8000 },
  },
  {
    group: '役の複合', title: '混老頭+七対子', hand: '1199m1199p11s11z4z', win: '4z', by: 'ron',
    calc: '七対子2+混老頭2=4翻25符．25×2⁶=1600．×4=6400',
    expect: { yaku: { 七対子: 2, 混老頭: 2 }, fu: 25, pay: 6400 },
  },
  {
    group: '役の複合', title: '対々和+三暗刻+断么九(シャンポンのロン)', hand: '222m444p777s66m88s', win: '8s', by: 'ron',
    calc: 'ロンした8sは明刻なので四暗刻ではない．対々和2+三暗刻2+断么九1=5翻で満貫8000',
    expect: { yaku: { 対々和: 2, 三暗刻: 2, 断么九: 1 }, limit: '満貫', pay: 8000 },
  },
  {
    group: '役の複合', title: '小三元は役牌2つと複合する', hand: '456m78p666z77z', melds: ['pon 555z'], win: '9p', by: 'ron',
    calc: '20+白明刻4+發暗刻8+中の雀頭2=34→40符．白1+發1+小三元2=4翻．40×2⁶=2560>2000で満貫8000',
    expect: { yaku: { '役牌 白': 1, '役牌 發': 1, 小三元: 2 }, fu: 40, limit: '満貫', pay: 8000 },
  },
  {
    group: '役の複合', title: '三色同刻(鳴き)', hand: '45m99p333s', melds: ['pon 333m', 'pon 333p'], win: '6m', by: 'ron',
    calc: '20+明刻2+2+暗刻4=28→30符．三色同刻2翻．480×4=1920→2000',
    expect: { yaku: { 三色同刻: 2 }, fu: 30, pay: 2000 },
  },
  {
    group: '役の複合', title: '三槓子+断么九', hand: '23p66m', melds: ['ankan 2222m', 'daiminkan 8888p', 'kakan 7777s'], win: '4p', by: 'ron',
    calc: '20+暗槓16+明槓8+加槓8=52→60符．三槓子2+断么九1=3翻．60×2⁵=1920．×4=7680→7700',
    expect: { yaku: { 三槓子: 2, 断么九: 1 }, fu: 60, pay: 7700 },
  },
  {
    group: '役の複合', title: '一気通貫(門前)+平和', hand: '12345678m22p567s', win: '9m', by: 'ron',
    calc: '一気通貫2+平和1=3翻30符．30×2⁵=960．×4=3840→3900',
    expect: { yaku: { 一気通貫: 2, 平和: 1 }, fu: 30, pay: 3900 },
  },
  {
    group: '役の複合', title: '一気通貫(鳴き)は1翻', hand: '45678m22p567s', melds: ['chi 123m'], win: '9m', by: 'ron',
    calc: '鳴くと1翻下がる．30符1翻=1000',
    expect: { yaku: { 一気通貫: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '役の複合', title: '三色同順(鳴き)+断么九', hand: '234p23s678m88p', melds: ['chi 234m'], win: '4s', by: 'ron',
    calc: '三色同順(鳴き)1+断么九1=2翻30符．480×4=1920→2000',
    expect: { yaku: { 三色同順: 1, 断么九: 1 }, fu: 30, pay: 2000 },
  },
  {
    group: '役の複合', title: '一盃口+断么九(嵌張)', hand: '22344m567p678s88s', win: '3m', by: 'ron',
    calc: '20+10+嵌張2=32→40符．一盃口1+断么九1=2翻．40×2⁴=640．×4=2560→2600',
    expect: { yaku: { 一盃口: 1, 断么九: 1 }, fu: 40, pay: 2600 },
  },
  {
    group: '役の複合', title: '槍槓だけで和了', hand: '123m789p46s99s', melds: ['chi 123p'], win: '5s', by: 'ron', flags: ['chankan'],
    calc: '20+嵌張2=22→30符．槍槓1翻=1000',
    expect: { yaku: { 槍槓: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: '役の複合', title: '両立直+海底摸月', hand: '123m789p46s99s123p', win: '5s', by: 'tsumo', riichi: 'double', flags: ['lastTile'],
    calc: '20+嵌張2+ツモ2=24→30符．両立直2+ツモ1+海底1=4翻．1920．子1920→2000，親3840→3900',
    expect: { yaku: { 両立直: 2, 門前清自摸和: 1, 海底摸月: 1 }, fu: 30, pay: [2000, 3900] },
  },

  // ───────── ドラと上限 ─────────
  {
    group: 'ドラと上限', title: '赤，表，裏ドラを数える', hand: '123067m345p67s99s', win: '8s', by: 'ron', riichi: 'riichi', dora: '2p', ura: '5m',
    calc: 'リーチ1+平和1+赤5m1+表ドラ3p1+裏ドラ6m1=5翻で満貫8000',
    expect: { yaku: { 立直: 1, 平和: 1 }, doraHan: 3, limit: '満貫', pay: 8000 },
  },
  {
    group: 'ドラと上限', title: 'リーチしていなければ裏ドラは数えない', hand: '123567m345p67s99s', win: '8s', by: 'ron', ura: '5m',
    calc: '平和1翻30符=1000',
    expect: { yaku: { 平和: 1 }, fu: 30, pay: 1000 },
  },
  {
    group: 'ドラと上限', title: '同じ表示牌が2枚あればドラは2倍', hand: '123567m345p67s99s', win: '8s', by: 'ron', dora: '88s',
    calc: 'ドラは9sで2枚．表示牌2枚なので4翻．平和1+4=5翻で満貫8000',
    expect: { yaku: { 平和: 1 }, doraHan: 4, limit: '満貫', pay: 8000 },
  },
  {
    group: 'ドラと上限', title: '清一色+一気通貫+一盃口で倍満', hand: '1122345678999m', win: '3m', by: 'ron',
    calc: '123+123+456+789+99と読む．12に3なので辺張で，平和は付かない．清一色6+一気通貫2+一盃口1=9翻で倍満．4000×4=16000',
    expect: { yaku: { 清一色: 6, 一気通貫: 2, 一盃口: 1 }, limit: '倍満', pay: 16000 },
  },
  {
    group: 'ドラと上限', title: '数え役満(13翻)．大車輪は採用しない', hand: '2233445566788p', win: '7p', by: 'ron', riichi: 'riichi', flags: ['ippatsu'],
    calc: '清一色6+二盃口3+断么九1+平和1+リーチ1+一発1=13翻．8000×4=32000',
    expect: { yaku: { 清一色: 6, 二盃口: 3, 断么九: 1, 平和: 1, 立直: 1, 一発: 1 }, limit: '数え役満', pay: 32000 },
  },

  // ───────── 役満 ─────────
  {
    group: '役満', title: '国士無双(13面待ちも1倍)', hand: '19m19p19s1234567z', win: '1m', by: 'ron',
    calc: '役満1つ．8000×4=32000', expect: { yaku: { 国士無双: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '四暗刻(ツモ)', hand: '222m444p777s66m88s', win: '8s', by: 'tsumo',
    calc: '子は8000，親は16000', expect: { yaku: { 四暗刻: 0 }, limit: '役満', pay: [8000, 16000] },
  },
  {
    group: '役満', title: '四暗刻単騎はロンでも成立し，1倍', hand: '222m444p777s888s6m', win: '6m', by: 'ron',
    calc: '刻子4つはすべて手の内で完成済み．8000×4=32000', expect: { yaku: { 四暗刻: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '大三元(鳴き，親)', hand: '777z234m9s', melds: ['pon 555z', 'pon 666z'], win: '9s', by: 'ron', seat: '東',
    calc: '親の役満．8000×6=48000', expect: { yaku: { 大三元: 0 }, limit: '役満', pay: 48000 },
  },
  {
    group: '役満', title: '小四喜', hand: '333z44z23m', melds: ['pon 111z', 'pon 222z'], win: '4m', by: 'ron',
    calc: '東南西の刻子と北の雀頭．32000', expect: { yaku: { 小四喜: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '大四喜は1倍', hand: '444z5m', melds: ['pon 111z', 'pon 222z', 'pon 333z'], win: '5m', by: 'ron',
    calc: '東南西北の刻子．雀頭が数牌なので字一色は付かない．32000', expect: { yaku: { 大四喜: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '緑一色は發なしでも成立', hand: '2222334888s', melds: ['pon 666s'], win: '4s', by: 'ron',
    calc: '22+234+234+888+666と読む．2,3,4,6,8索だけ．8000×4=32000', expect: { yaku: { 緑一色: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '清老頭', hand: '999s1p', melds: ['pon 111m', 'pon 999m', 'pon 111s'], win: '1p', by: 'ron',
    calc: '1と9だけの刻子4つと雀頭．32000', expect: { yaku: { 清老頭: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '四槓子', hand: '5p', melds: ['ankan 2222m', 'daiminkan 8888p', 'kakan 7777s', 'kakan 3333z'], win: '5p', by: 'ron',
    calc: '槓子4つ．8000×4=32000', expect: { yaku: { 四槓子: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '九蓮宝燈(純正も1倍)', hand: '1112345678999s', win: '5s', by: 'ron',
    calc: '1112345678999+5．赤でない5sを使う．32000', expect: { yaku: { 九蓮宝燈: 0 }, limit: '役満', pay: 32000 },
  },
  {
    group: '役満', title: '地和', hand: '123567m345p67s99s', win: '8s', by: 'tsumo', flags: ['firstDraw'],
    calc: '子の最初のツモ．通常の役は数えない．8000 / 16000', expect: { yaku: { 地和: 0 }, limit: '役満', pay: [8000, 16000] },
  },
  {
    group: '役満', title: '天和', hand: '123567m345p67s99s', win: '8s', by: 'tsumo', seat: '東', flags: ['firstDraw'],
    calc: '親の最初のツモ．子が16000ずつ', expect: { yaku: { 天和: 0 }, limit: '役満', pay: [16000] },
  },
  {
    group: '役満', title: '字一色+四暗刻の複合は2倍', hand: '222z333z444z55z66z', win: '6z', by: 'tsumo',
    calc: '南西北の刻子+發の刻子，白の雀頭．小四喜は風牌の雀頭でないので不成立．8000×2=16000．子16000，親32000',
    expect: { yaku: { 字一色: 0, 四暗刻: 0 }, limit: '役満', pay: [16000, 32000] },
  },
  {
    group: '役満', title: '七対子形の字一色', hand: '1122334455667z', win: '7z', by: 'ron',
    calc: '字牌7種を2枚ずつ．32000', expect: { yaku: { 字一色: 0 }, limit: '役満', pay: 32000 },
  },
];
