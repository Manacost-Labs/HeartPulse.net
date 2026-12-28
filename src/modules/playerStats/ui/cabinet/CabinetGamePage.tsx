import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import type { BoardCardMeta } from '../../../../shared/ui/minionBoardModel';
import { useGameDetail } from '../../hooks/cabinetData';
import type { GameCardLists, GameDetail } from '../../model/cabinet';
import { CLASS_GENITIVE, cardCounts } from '../../model/cabinetGames';
import { cabinetHref, cabinetPath } from '../../model/cabinetRoutes';
import { CLASS_LABELS, MODE_LABELS, cardImageUrl, classIconUrl, formatDuration, formatGameDate, formatNumber, formatSigned, rankLabel } from '../../model/format';
import type { HearthstoneClass } from '../../model/stats';
import { MinionBoard } from '../MinionBoard';
import { CabinetEmpty, CabinetError, CabinetKpis, CabinetPageHeader, CabinetSection, CabinetSkeleton, type CabinetKpi } from './CabinetParts';
import './CabinetGames.css';

const RESULT = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' } as const;
const TONE = { win: 'better', loss: 'worse', tie: undefined } as const;
const COMBAT = { win: 'победа', loss: 'поражение', tie: 'ничья' } as const;
const combatDamage = ({ damageDealt, damageTaken }: { damageDealt: number; damageTaken: number }) =>
  damageDealt ? `, нанесено ${damageDealt} урона` : damageTaken ? `, получено ${damageTaken} урона` : '';

type Names = Record<string, string>;
const HISTORY = { href: cabinetPath({ section: 'games' }), label: 'История игр' };

const signTone = (value: number | null) => (value === null || value === 0 ? undefined : value > 0 ? 'better' as const : 'worse' as const);
const turnOrder = (wentFirst: boolean | null): CabinetKpi[] => (wentFirst === null ? [] : [{ label: 'Ход', value: wentFirst ? 'Первым' : 'Вторым, с монеткой' }]);

/** Копирует код колоды; итог объявляется экранному диктору и гаснет через две секунды (как у колод стримеров). */
function CopyCode({ code }: { code: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return undefined;
    const timer = window.setTimeout(() => setState('idle'), 2_000);
    return () => window.clearTimeout(timer);
  }, [state]);
  const copy = () => {
    if (!navigator.clipboard) return setState('failed');
    void navigator.clipboard.writeText(code).then(() => setState('copied'), () => setState('failed'));
  };
  return (
    <span className="player-cabinet-copy">
      <button type="button" className="player-cabinet-button player-cabinet-button--quiet" onClick={copy}>
        {state === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}Скопировать код колоды
      </button>
      <span role="status">{state === 'copied' ? 'Скопировано' : state === 'failed' ? 'Не вышло скопировать' : ''}</span>
    </span>
  );
}

function ClassFace({ playerClass, heroCardId, label }: { playerClass: HearthstoneClass; heroCardId?: string | null; label: string }) {
  return (
    <span className="player-cabinet-face">
      <img className={heroCardId ? 'player-cabinet-face__hero' : undefined} src={heroCardId ? cardImageUrl(heroCardId) : classIconUrl(playerClass)} alt=""
        width={48} height={48} loading="lazy" decoding="async" />
      <span><small>{label}</small><strong>{CLASS_LABELS[playerClass]}</strong></span>
    </span>
  );
}

function header(game: GameDetail, names: Names): { kind: string; title: string } {
  if (game.mode === 'battlegrounds') {
    const detail = game.battlegrounds;
    return { kind: `${MODE_LABELS.battlegrounds}${detail.duos ? ', дуо' : ''}`, title: `${names[detail.heroCardId] ?? 'Герой'}: ${detail.placement}-е место` };
  }
  const { playerClass, opponentClass } = game.mode === 'arena' ? game.arena : game.constructed;
  const kind = game.mode === 'arena'
    ? `${game.arena.underground ? 'Подпольная арена' : MODE_LABELS.arena}, игра ${game.arena.gameNumber}`
    : `${MODE_LABELS[game.mode]}, ${game.constructed.ranked ? 'рейтинговая игра' : 'обычная игра'}`;
  return { kind, title: `${RESULT[game.result]}: ${CLASS_LABELS[playerClass]} против ${CLASS_GENITIVE[opponentClass]}` };
}

/** «6 100 → 6 162»; one side alone says which one it is, and an unchanged value is not repeated. */
function changeFact(label: string, before: string | null, after: string | null): CabinetKpi[] {
  if (after === null) return before === null ? [] : [{ label: `${label} до игры`, value: before }];
  return [{ label, value: before === null || before === after ? after : `${before} → ${after}` }];
}

function facts(game: GameDetail): CabinetKpi[] {
  const common: CabinetKpi[] = [
    { label: 'Дата', value: <time dateTime={new Date(game.startedAt).toISOString()}>{formatGameDate(game.startedAt)}</time> },
    { label: 'Длительность', value: formatDuration(game.durationSeconds) },
    ...(game.turns === null ? [] : [{ label: 'Ходов', value: formatNumber(game.turns) }]),
  ];
  if (game.mode === 'battlegrounds') {
    const { ratingBefore, ratingAfter, tavernTier } = game.battlegrounds;
    const delta = ratingBefore !== null && ratingAfter !== null ? ratingAfter - ratingBefore : null;
    return [
      { label: 'Место', value: `${game.battlegrounds.placement}-е`, tone: TONE[game.result] },
      ...common,
      ...changeFact('Рейтинг', ratingBefore === null ? null : formatNumber(ratingBefore), ratingAfter === null ? null : formatNumber(ratingAfter)),
      ...(delta === null ? [] : [{ label: 'Изменение', value: formatSigned(delta), tone: signTone(delta) }]),
      ...(tavernTier === null ? [] : [{ label: 'Таверна', value: `${tavernTier}-й уровень` }]),
    ];
  }
  if (game.mode === 'arena') {
    const { winsBefore, lossesBefore, wentFirst } = game.arena;
    return [
      { label: 'Итог', value: RESULT[game.result], tone: TONE[game.result] },
      ...common,
      ...(winsBefore === null || lossesBefore === null ? [] : [{ label: 'Счёт забега до игры', value: `${winsBefore}–${lossesBefore}` }]),
      ...turnOrder(wentFirst),
    ];
  }
  const { ranked, rankBefore, rankAfter, wentFirst } = game.constructed;
  return [
    { label: 'Итог', value: RESULT[game.result], tone: TONE[game.result] },
    ...common,
    ...(ranked ? changeFact('Ранг', rankBefore && rankLabel(rankBefore), rankAfter && rankLabel(rankAfter)) : []),
    ...turnOrder(wentFirst),
  ];
}

function CardNames({ cardIds, names }: { cardIds: readonly string[]; names: Names }) {
  return (
    <ul className="player-cabinet-cardlist">
      {cardCounts(cardIds).map(({ cardId, count }) => (
        <li key={cardId}><span>{names[cardId] ?? cardId}</span>{count > 1 ? <small aria-label={`${count} копии`}>×{count}</small> : null}</li>
      ))}
    </ul>
  );
}

function CardRow({ title, cardIds, names, marked }: { title: string; cardIds: readonly string[]; names: Names; marked?: ReadonlySet<string> }) {
  return (
    <figure className="player-cabinet-hand">
      <figcaption>{title}</figcaption>
      <ul>
        {cardIds.map((cardId, index) => (
          <li key={`${cardId}-${index}`} data-replaced={marked?.has(cardId) || undefined}>
            <img src={cardImageUrl(cardId)} alt={names[cardId] ?? cardId} width={96} height={133} loading="lazy" decoding="async" />
            {marked?.has(cardId) ? <small>заменена</small> : null}
          </li>
        ))}
      </ul>
    </figure>
  );
}

function CardLists({ lists, names }: { lists: GameCardLists; names: Names }) {
  const { mulligan, opponentCards, finalDeck } = lists;
  const hand = mulligan?.initial?.length ? mulligan.initial : null;
  if (!hand && !mulligan?.after?.length && !opponentCards.length && !finalDeck.length) return null;
  const replaced = new Set(mulligan?.replaced ?? []);
  return (
    <CabinetSection id="cabinet-game-cards" title="Карты партии">
      {hand ? <CardRow title="Стартовая рука" cardIds={hand} names={names} marked={replaced} /> : null}
      {mulligan?.after?.length ? <CardRow title="Рука после замены" cardIds={mulligan.after} names={names} /> : null}
      <div className="player-cabinet-cardgroups">
        {finalDeck.length ? <div><h3>Моя колода к концу игры</h3><CardNames cardIds={finalDeck} names={names} /></div> : null}
        {opponentCards.length ? <div><h3>Карты соперника</h3><CardNames cardIds={opponentCards} names={names} /></div> : null}
      </div>
    </CabinetSection>
  );
}

function Opponents({ game, names, cardMeta }: { game: GameDetail; names: Names; cardMeta?: Record<string, BoardCardMeta> }) {
  if (game.mode === 'battlegrounds') {
    const { heroCardId, duos, finalBoard, combats, heroOptions } = game.battlegrounds;
    const others = heroOptions.flatMap(option => (option !== heroCardId && names[option] ? [names[option]] : []));
    return (
      <>
        <div className="player-cabinet-game-links">
          <a className="player-cabinet-link" href={cabinetHref({ section: 'battlegrounds', heroCardId }, { duos: duos || null })}>Статистика героя<ArrowRight size={15} aria-hidden="true" /></a>
          <a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { mode: 'battlegrounds', heroCardId })}>Все игры этим героем<ArrowRight size={15} aria-hidden="true" /></a>
        </div>
        {finalBoard.length ? <div className="player-cabinet-block"><h3>Стол в конце игры</h3><MinionBoard board={finalBoard} names={names} cardMeta={cardMeta} /></div> : null}
        {combats.length ? (
          <div className="player-cabinet-block">
            <h3>Бои по ходам</h3>
            <ol className="player-cabinet-combats">
              {combats.map(combat => (
                <li key={combat.turn} data-result={combat.result}
                  title={`Ход ${combat.turn}: ${COMBAT[combat.result]}${combatDamage(combat)}`}>
                  <span className="player-cabinet-sr">Ход </span>{combat.turn}
                  <span className="player-cabinet-sr">: {COMBAT[combat.result]}{combatDamage(combat)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        {others.length ? <p className="player-cabinet-muted">Герои на выбор: {others.join(', ')}.</p> : null}
      </>
    );
  }
  const detail = game.mode === 'arena' ? game.arena : game.constructed;
  const heroes = game.mode === 'arena' ? { own: null, opponent: null } : { own: game.constructed.heroCardId, opponent: game.constructed.opponentHeroCardId };
  const deckName = game.mode === 'arena' ? null : game.constructed.deckName ?? game.constructed.archetype;
  const opponentArchetype = game.mode === 'arena' ? null : game.constructed.opponentArchetype;
  return (
    <>
      <div className="player-cabinet-faces">
        <ClassFace playerClass={detail.playerClass} heroCardId={heroes.own} label={deckName ?? 'Мой класс'} />
        <span className="player-cabinet-faces__vs" aria-hidden="true">против</span>
        <ClassFace playerClass={detail.opponentClass} heroCardId={heroes.opponent} label={opponentArchetype ?? 'Соперник'} />
      </div>
      {detail.deckCode ? <CopyCode code={detail.deckCode} /> : null}
      {game.mode === 'standard' || game.mode === 'wild' ? (
        <div className="player-cabinet-game-links">
          <a className="player-cabinet-link" href={cabinetPath({ section: game.mode, deckId: game.deckId })}>Статистика колоды<ArrowRight size={15} aria-hidden="true" /></a>
          <a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { mode: game.mode, deckId: game.deckId })}>Все игры этой колодой<ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      ) : null}
    </>
  );
}

/** One game: its header, facts, sides, card lists and the web replay when the account uploaded one. */
export function CabinetGameBody({ game, names, cardMeta }: { game: GameDetail; names: Names; cardMeta?: Record<string, BoardCardMeta> }) {
  const { kind, title } = header(game, names);
  return (
    <>
      <CabinetPageHeader back={HISTORY} title={title} description={kind} />
      <CabinetSection id="cabinet-game" title="Как прошла игра" lead>
        <CabinetKpis items={facts(game)} />
        <Opponents game={game} names={names} cardMeta={cardMeta} />
      </CabinetSection>
      {game.replayId ? (
        <CabinetSection id="cabinet-game-replay" title="Повтор игры"
          actions={<a className="player-cabinet-link" href={`/replay/${encodeURIComponent(game.replayId)}/`}>Открыть повтор<ArrowRight size={15} aria-hidden="true" /></a>}>
          <iframe className="player-cabinet-replay" src={`/embed/replay/${encodeURIComponent(game.replayId)}/?theme=dark`} title="Повтор игры" loading="lazy" />
        </CabinetSection>
      ) : null}
      <CardLists lists={game.cardLists} names={names} />
    </>
  );
}

/** The answer for a game that is missing, another account's or malformed: the API says 404 for each. */
export function CabinetGameNotFound() {
  return (
    <>
      <CabinetPageHeader back={HISTORY} title="Игра не найдена" />
      <CabinetEmpty title="Такой игры нет в вашей истории" text={(
        <a className="player-cabinet-link" href={cabinetHref({ section: 'games' })}>Вся история<ArrowRight size={15} aria-hidden="true" /></a>
      )} />
    </>
  );
}

/** `/me/games/<gameId>/` (docs/specs/player-stats-pages.md «Game»). */
export function CabinetGamePage({ gameId }: { gameId: string }) {
  const answer = useGameDetail(gameId);
  if (answer.status === 'error' && answer.notFound) return <CabinetGameNotFound />;
  if (answer.data) return <CabinetGameBody game={answer.data.game} names={answer.data.cards} cardMeta={answer.data.cardMeta} />;
  return (
    <>
      <CabinetPageHeader back={HISTORY} title="Игра" />
      {answer.status === 'error' ? <CabinetError message={answer.message} onRetry={answer.retry} /> : <CabinetSkeleton blocks={2} />}
    </>
  );
}
