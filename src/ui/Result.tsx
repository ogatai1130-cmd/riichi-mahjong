import type { ReactNode } from 'react';
import type { PlayerView, RoundResult, Seat, Standing, WinRecord } from '../engine/public.ts';
import { Meld } from './Board.tsx';
import { playerName, signed, WINDS } from './labels.ts';
import { Tile } from './Tile.tsx';

export function RoundResultSheet({ view, result, numbers, children }: {
  view: PlayerView; result: RoundResult; numbers: boolean; children: ReactNode;
}) {
  return (
    <div className="sheet-back">
      <div className="sheet result" role="dialog" aria-label="局の結果">
        <div className="sheet-scroll">
          {result.type === 'win' && result.wins.map((w, i) => <Win key={w.seat} win={w} first={i === 0} loser={result.loser} view={view} numbers={numbers} />)}
          {result.type === 'exhaustive' && (
            <>
              <h2>{result.nagashi.length > 0 ? `流し満貫(${result.nagashi.map(playerName).join('，')})` : '流局'}</h2>
              <p>山の牌がなくなりました．{result.nagashi.length === 0 && 'テンパイの人は，ノーテンの人から点を受け取ります．'}</p>
              {view.players.map((p) => {
                const hand = result.tenpaiHands[p.seat];
                return (
                  <div key={p.seat} className="tenpai">
                    <b>{playerName(p.seat)}</b> {hand ? 'テンパイ' : 'ノーテン'}
                    {hand && <Tiles tiles={hand} numbers={numbers} />}
                  </div>
                );
              })}
            </>
          )}
          {result.type === 'abort' && (
            <>
              <h2>途中流局</h2>
              <p>{result.reason}のため，この局は点の移動なしでやり直します．</p>
            </>
          )}
          <table className="scores">
            <tbody>
              {view.players.map((p) => (
                <tr key={p.seat}>
                  <th>{WINDS[p.wind]} {playerName(p.seat)}</th>
                  <td className={result.deltas[p.seat] > 0 ? 'plus' : result.deltas[p.seat] < 0 ? 'minus' : ''}>{signed(result.deltas[p.seat])}</td>
                  <td>{p.score < 0 ? signed(p.score) : p.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="buttons">{children}</div>
      </div>
    </div>
  );
}

const Tiles = ({ tiles, numbers }: { tiles: readonly number[]; numbers: boolean }) => (
  <span className="tiles">{[...tiles].sort((a, b) => a - b).map((t) => <Tile key={t} tile={t} numbers={numbers} />)}</span>
);

function Win({ win, first, loser, view, numbers }: { win: WinRecord; first: boolean; loser: Seat | null; view: PlayerView; numbers: boolean }) {
  const { yaku, yakuman, dora, fu, han, limit } = win.result;
  const rows: [string, string][] = [
    ...yakuman.map((n): [string, string] => [n, '役満']),
    ...yaku.map((y): [string, string] => [y.name, `${y.han}翻`]),
    ...(yakuman.length > 0 ? [] : ([['ドラ', dora.dora], ['赤ドラ', dora.red], ['裏ドラ', dora.ura]] as const)
      .filter(([, n]) => n > 0).map(([name, n]): [string, string] => [name, `${n}翻`])),
  ];
  // 供託は場から受け取るので，4人の増減の合計が供託の分になる．本場は先頭の和了者だけが受け取る
  const deposits = win.deltas.reduce((a, b) => a + b, 0);
  const extras = [
    ...(first && view.honba > 0 ? [`${view.honba}本場 ${view.honba * 300}`] : []),
    ...(deposits > 0 ? [`供託 ${deposits}`] : []),
  ];
  return (
    <section className="win">
      <h2>{playerName(win.seat)}の{loser === null ? 'ツモ' : 'ロン'}</h2>
      {loser !== null && <p>{playerName(loser)}の牌で和了</p>}
      <div className="win-hand">
        <Tiles tiles={win.concealed.filter((t) => t !== win.winTile)} numbers={numbers} />
        <span className="tiles win-tile"><Tile tile={win.winTile} numbers={numbers} /></span>
        {view.players[win.seat].melds.map((m, i) => <Meld key={i} meld={m} numbers={numbers} />)}
      </div>
      <div className="indicators">
        ドラ表示 <Tiles tiles={view.doraIndicators} numbers={numbers} />
        {win.uraIndicators.length > 0 && <>裏 <Tiles tiles={win.uraIndicators} numbers={numbers} /></>}
      </div>
      <ul className="yaku">{rows.map(([name, value]) => <li key={name}><span>{name}</span><span>{value}</span></li>)}</ul>
      <p className="total">
        {yakuman.length === 0 && `${fu.fu}符${han}翻 `}{limit !== null && limit}
        <b>{signed(win.deltas[win.seat])}</b>
      </p>
      {extras.length > 0 && <p className="breakdown">うち{extras.join('，')}</p>}
      {yakuman.length === 0 && (
        <details>
          <summary>符の内訳</summary>
          <p>{fu.items.map((i) => `${i.label} ${i.fu}`).join(' + ')} = {fu.raw}符{fu.raw !== fu.fu && ` → ${fu.fu}符`}</p>
        </details>
      )}
      {win.liable !== null && <p>{playerName(win.liable)}の責任払い</p>}
    </section>
  );
}

export function StandingsSheet({ standings, onClose }: { standings: readonly Standing[]; onClose: () => void }) {
  return (
    <div className="sheet-back">
      <div className="sheet" role="dialog" aria-label="最終結果">
        <h2>最終結果</h2>
        <table className="scores standings">
          <thead><tr><th>順位</th><th></th><th>持ち点</th><th>成績</th></tr></thead>
          <tbody>
            {standings.map((s) => (
              <tr key={s.seat} className={s.seat === 0 ? 'me' : ''}>
                <th>{s.rank}位</th>
                <td>{playerName(s.seat)}</td>
                <td>{s.score < 0 ? signed(s.score) : s.score}</td>
                <td className={s.points > 0 ? 'plus' : 'minus'}>{s.points > 0 ? '+' : s.points < 0 ? '−' : ''}{Math.abs(s.points).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">成績は，30000点との差を1000点単位で表し，順位点(1位 +40，2位 +10，3位 −10，4位 −20)を加えたものです．</p>
        <div className="buttons"><button className="primary" onClick={onClose}>タイトルへ戻る</button></div>
      </div>
    </div>
  );
}
