import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BattlegroundsGameDetail, GameDetail } from '../../model/cabinet';
import { cabinetHref } from '../../model/cabinetRoutes';
import { cardImageUrl, formatNumber } from '../../model/format';
import { heroChoices, offerKind, tavernPicks, tribeNames } from '../../model/gamePage';
import type { BoardCardMeta } from '../../../../shared/ui/minionBoardModel';
import { MinionBoard } from '../MinionBoard';
import { CabinetSection } from './CabinetParts';
import { useCardPreview } from './useCardPreview';

type Names = Record<string, string>;
type Combat = BattlegroundsGameDetail['combats'][number];
const COMBAT = { win: 'победа', loss: 'поражение', tie: 'ничья' } as const;
const PICKS_SHOWN = 6;

const combatText = ({ turn, result, damageDealt, damageTaken, opponentHeroCardId }: Combat, names: Names) =>
  `Ход ${turn}: ${COMBAT[result]}${damageDealt ? `, нанесено ${damageDealt} урона` : damageTaken ? `, получено ${damageTaken} урона` : ''}`
  + (opponentHeroCardId && names[opponentHeroCardId] ? `, соперник ${names[opponentHeroCardId]}` : '');

/** Every combat as a column: the damage dealt goes up, the damage taken goes down, the opponent's hero stands below. */
function CombatDamage({ combats, names }: { combats: readonly Combat[]; names: Names }) {
  const peak = Math.max(1, ...combats.map(combat => Math.max(combat.damageDealt, combat.damageTaken)));
  // The number and its gap take the first 21px of the row.
  const size = (damage: number) => ({ blockSize: `calc((100% - 21px) * ${damage / peak})` });
  const opponents = combats.some(combat => combat.opponentHeroCardId);
  return (
    <ol className="player-cabinet-fights" style={{ gridTemplateColumns: `repeat(${combats.length}, minmax(0, 1fr))` }}>
      {combats.map(combat => (
        <li key={combat.turn} data-result={combat.result} title={combatText(combat, names)}>
          <span className="player-cabinet-sr">{combatText(combat, names)}</span>
          <span className="player-cabinet-fights__up" aria-hidden="true">
            {combat.damageDealt ? <><b>{combat.damageDealt}</b><i style={size(combat.damageDealt)} /></> : null}
          </span>
          <span className="player-cabinet-fights__turn" aria-hidden="true">{combat.turn}</span>
          <span className="player-cabinet-fights__down" aria-hidden="true">
            {combat.damageTaken ? <><i style={size(combat.damageTaken)} /><b>{combat.damageTaken}</b></> : null}
          </span>
          {opponents ? (
            <span className="player-cabinet-fights__hero">
              {combat.opponentHeroCardId ? <img className="player-cabinet-portrait" src={cardImageUrl(combat.opponentHeroCardId)} alt="" width={36} height={36} loading="lazy" decoding="async" /> : null}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function HeroChoice({ detail, names }: { detail: BattlegroundsGameDetail; names: Names }) {
  const heroes = heroChoices(detail).filter(heroCardId => names[heroCardId]);
  if (heroes.length < 2) return null;
  return (
    <CabinetSection id="cabinet-game-heroes" title="Герои на выбор">
      <ul className="player-cabinet-heropick">
        {heroes.map(heroCardId => (
          <li key={heroCardId} data-picked={heroCardId === detail.heroCardId || undefined}>
            <a href={cabinetHref({ section: 'battlegrounds', heroCardId }, { duos: detail.duos || null })}>
              <img className="player-cabinet-portrait" src={cardImageUrl(heroCardId)} alt="" width={72} height={72} loading="lazy" decoding="async" />
              <span><strong>{names[heroCardId]}</strong>{heroCardId === detail.heroCardId ? <small>Мой выбор</small> : null}</span>
            </a>
          </li>
        ))}
      </ul>
    </CabinetSection>
  );
}

/** What the tavern offered turn by turn: the taken card stands out, the others are dimmed. */
function TavernPicks({ detail, names }: { detail: BattlegroundsGameDetail; names: Names }) {
  const [all, setAll] = useState(false);
  const { list, trigger, preview } = useCardPreview<HTMLOListElement>();
  const picks = tavernPicks(detail.offers);
  if (!picks.length) return null;
  return (
    <CabinetSection id="cabinet-game-picks" title="Выбор по ходам">
      <ol className="player-cabinet-picks" ref={list}>
        {(all ? picks : picks.slice(0, PICKS_SHOWN)).map((offer, row) => (
          <li key={row}>
            <h3>Ход {offer.turn} <small>{offerKind(offer.kind)}</small></h3>
            <ul>
              {offer.offered.map((cardId, index) => {
                const picked = cardId === offer.picked && offer.offered.indexOf(cardId) === index;
                const name = names[cardId] ?? 'Неизвестная карта';
                return (
                  <li key={`${cardId}-${index}`} data-picked={picked || undefined}>
                    <button {...trigger({ cardId, name }, `${row}-${index}`)} aria-label={picked ? `${name}, выбрана` : name}>
                      <img src={`/api/card-image/${encodeURIComponent(cardId)}/small.webp`} alt="" width={180} height={248} loading="lazy" decoding="async" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p>{offer.picked ? names[offer.picked] ?? '' : 'Ничего не выбрано'}</p>
          </li>
        ))}
      </ol>
      {preview}
      {picks.length > PICKS_SHOWN ? (
        <button type="button" className="player-cabinet-button player-cabinet-button--quiet" aria-expanded={all} onClick={() => setAll(value => !value)}>
          {all ? 'Свернуть' : `Показать весь выбор (${formatNumber(picks.length)})`}
        </button>
      ) : null}
    </CabinetSection>
  );
}

function Tavern({ detail, names }: { detail: BattlegroundsGameDetail; names: Names }) {
  const tribes = tribeNames(detail.races);
  const anomaly = detail.anomalyCardId ? names[detail.anomalyCardId] : null;
  if (!tribes.length && !anomaly) return null;
  return (
    <dl className="player-cabinet-tavern">
      {tribes.length ? <div><dt>Типы существ в игре</dt><dd>{tribes.join(', ')}</dd></div> : null}
      {anomaly ? <div><dt>Аномалия</dt><dd>{anomaly}</dd></div> : null}
    </dl>
  );
}

/** Under the numbers of a Battlegrounds game: the links, the final board, the combats, the offered heroes and the picks. */
export function CabinetGameBattlegrounds({ game, names, cardMeta }: {
  game: Extract<GameDetail, { mode: 'battlegrounds' }>; names: Names; cardMeta?: Record<string, BoardCardMeta>;
}) {
  const { battlegrounds: detail } = game;
  const { heroCardId, duos, finalBoard, combats } = detail;
  return (
    <>
      <div className="player-cabinet-gamebody">
        <Tavern detail={detail} names={names} />
        <div className="player-cabinet-game-links">
          <a className="player-cabinet-link" href={cabinetHref({ section: 'battlegrounds', heroCardId }, { duos: duos || null })}>Статистика героя<ArrowRight size={15} aria-hidden="true" /></a>
          <a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { mode: 'battlegrounds', heroCardId })}>Все игры этим героем<ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      </div>
      {finalBoard.length ? (
        <CabinetSection id="cabinet-game-board" title="Стол в конце игры">
          <div className="player-cabinet-boardplate"><MinionBoard board={finalBoard} names={names} cardMeta={cardMeta} /></div>
        </CabinetSection>
      ) : null}
      {combats.length ? (
        <CabinetSection id="cabinet-game-fights" title="Бои по ходам" description="Вверх — нанесённый урон, вниз — полученный.">
          <CombatDamage combats={combats} names={names} />
        </CabinetSection>
      ) : null}
      <HeroChoice detail={detail} names={names} />
      <TavernPicks detail={detail} names={names} />
    </>
  );
}
