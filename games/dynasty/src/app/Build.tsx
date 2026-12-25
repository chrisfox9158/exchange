// The build menu: one page for all the buildings. Pick one, see what the next level brings, and pay for it.
import { BUILDING_NAMES, gives, OPEN, stageOf, START, STEPS, TOP, type Building } from '../engine/buildings';
import { Scene } from './HorsePage';
import type { Tell } from './Lists';
import { money, short } from './pieces';
import { closeUp } from './Portrait';
import type { SeasonView } from './seasonView';

export function Build({ what, view: { me, costs }, color, choose, onBack, tell }: { what: Building; view: SeasonView; color: string; choose: (b: Building) => void; onBack: () => void; tell: Tell }) {
  const level = me.levels[what], next = level + 1, price = costs.build[what], left = costs.builds - me.built, steps = STEPS[what];
  const ahead = Object.entries(steps).filter(([l]) => Number(l) > next);
  const why = price === null ? 'It can’t get any better' : left < 1 ? 'Building opens again next year' : me.cash < price ? `You need ${money(price)}` : null;
  return (
    <>
      <Scene place="red" key={closeUp(what, level)} picture={closeUp(what, level)} {...(what === 'office' && { livery: `livery-view-office-${stageOf('office', level)}`, color })} onBack={onBack} />
      <div className="pane build">
        <div className="seg3 seven">{OPEN.map((b) => <button key={b} aria-pressed={b === what} onClick={() => choose(b)}>{BUILDING_NAMES[b].replace('Training track', 'Track').replace('Racing barn', 'Racing').replace('Breeding barn', 'Breeding').replace('Vet clinic', 'Vet').replace('Front office', 'Office').replace('Scouting office', 'Scouts')}<small>{me.levels[b] ? `Level ${me.levels[b]}` : 'Not built'}</small></button>)}</div>
        <div className="ladder" role="img" aria-label={`Level ${level} of ${TOP}`}>{Array.from({ length: TOP }, (_, i) => <i key={i} className={`${i < level ? 'on' : i === level ? 'next' : ''}${steps[i + 1] ? ' big' : ''}`}>{i + 1}</i>)}</div>
        {price !== null && (
          <div className="offer">
            <h2>Level {next}<em>{short(price)}</em></h2>
            {steps[next] && <p><b>{steps[next]}</b></p>}
            <p className={what === 'scouting' ? 'tall' : ''}>{gives(what, next)}{level > START[what] && <small>Now {what === 'scouting' ? gives(what, level).toLowerCase() : gives(what, level).match(/\d+%/)![0]}</small>}</p>
          </div>
        )}
        {price === null && <p className="say">{gives(what, level)}. There is nothing left to improve.</p>}
        {ahead.length > 0 && <div className="ahead"><h3>Further on</h3>{ahead.map(([l, s]) => <p key={l}><i>{l}</i>{s}</p>)}</div>}
      </div>
      <div className="foot">
        <button className="main" disabled={!!why} onClick={() => tell({ type: 'build', what })}>{why ?? `Build ${level ? `level ${next}` : `the ${BUILDING_NAMES[what].toLowerCase()}`} for ${money(price!)}`}</button>
        <p className="fine">{left > 0 ? `${left} of ${costs.builds} levels left this year` : `You added ${costs.builds} levels this year`}</p>
      </div>
    </>
  );
}
