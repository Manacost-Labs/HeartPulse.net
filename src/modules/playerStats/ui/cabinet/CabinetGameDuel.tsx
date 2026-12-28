import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, X } from 'lucide-react';
import type { ArenaRunGame, GameCardLists, GameDetail, GameDetailAnswer } from '../../model/cabinet';
import { cardCounts } from '../../model/cabinetGames';
import { cabinetHref, cabinetPath, gamePath } from '../../model/cabinetRoutes';
import { CLASS_LABELS, classIconUrl } from '../../model/format';
import { replacedInHand, runScore } from '../../model/gamePage';
import type { HearthstoneClass } from '../../model/stats';
import { CabinetSection } from './CabinetParts';
import { CabinetDeckList } from './constructed/CabinetDeckList';
import { useCardPreview } from './useCardPreview';

type DeckCards = NonNullable<GameDetailAnswer['decks']>['own'];
type Names = Record<string, string>;
type DuelGame = Exclude<GameDetail, { mode: 'battlegrounds' }>;
const RESULT = { win: 'победа', loss: 'поражение', tie: 'ничья' } as const;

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

function Side({ playerClass, label, name, lost }: { playerClass: HearthstoneClass; label: string; name: string | null; lost: boolean }) {
  return (
    <li data-lost={lost || undefined}>
      <img className="player-cabinet-duel__art" src={`/archetype-art/classes/${playerClass.toLowerCase()}-960.webp`} alt="" width={960} height={540} decoding="async" />
      <img src={classIconUrl(playerClass)} alt="" width={64} height={64} decoding="async" />
      <span><small>{label}</small><strong>{name ?? CLASS_LABELS[playerClass]}</strong>{name ? <small>{CLASS_LABELS[playerClass]}</small> : null}</span>
    </li>
  );
}

/** The two sides of the game on the art of their classes; the side that lost is dimmer. */
export function CabinetDuelSides({ game }: { game: DuelGame }) {
  const arena = game.mode === 'arena';
  const { playerClass, opponentClass } = arena ? game.arena : game.constructed;
  const detail = arena ? null : game.constructed;
  return (
    <ul className="player-cabinet-duel">
      <Side playerClass={playerClass} label="Я" name={detail?.deckName ?? detail?.archetype ?? null} lost={game.result === 'loss'} />
      <Side playerClass={opponentClass} label="Соперник" name={detail?.opponentArchetype ?? null} lost={game.result === 'win'} />
    </ul>
  );
}

function ArenaRun({ run, gameId }: { run: readonly ArenaRunGame[]; gameId: string }) {
  return (
    <CabinetSection id="cabinet-game-run" title={`Забег ${runScore(run)}`}>
      <ol className="player-cabinet-rungames">
        {run.map((entry, index) => (
          <li key={entry.id} data-result={entry.result}>
            <a href={gamePath(entry.id)} aria-current={entry.id === gameId ? 'page' : undefined}
              aria-label={`Игра ${index + 1}: ${RESULT[entry.result]}, соперник ${CLASS_LABELS[entry.opponentClass]}`} title={`${CLASS_LABELS[entry.opponentClass]}, ${RESULT[entry.result]}`}>
              <img src={classIconUrl(entry.opponentClass)} alt="" width={40} height={40} loading="lazy" decoding="async" />
              <span>{index + 1}{entry.result === 'win' ? <Check size={14} aria-hidden="true" /> : entry.result === 'loss' ? <X size={14} aria-hidden="true" /> : null}</span>
            </a>
          </li>
        ))}
      </ol>
    </CabinetSection>
  );
}

function Hand({ title, cardIds, names, replaced }: { title: string; cardIds: readonly string[]; names: Names; replaced?: readonly string[] }) {
  const { list, trigger, preview } = useCardPreview<HTMLUListElement>();
  const marked = replacedInHand(cardIds, replaced ?? []);
  return (
    <figure className="player-cabinet-hand">
      <figcaption>{title}</figcaption>
      <ul ref={list}>
        {cardIds.map((cardId, index) => {
          const name = names[cardId] ?? cardId;
          return (
            <li key={`${cardId}-${index}`} data-replaced={marked[index] || undefined}>
              <button {...trigger({ cardId, name }, `${cardId}-${index}`)} aria-label={name}>
                <img src={`/api/card-image/${encodeURIComponent(cardId)}/small.webp`} alt="" width={180} height={248} loading="lazy" decoding="async" />
              </button>
              {marked[index] ? <small>заменена</small> : null}
            </li>
          );
        })}
      </ul>
      {preview}
    </figure>
  );
}

function Mulligan({ mulligan, names }: { mulligan: GameCardLists['mulligan']; names: Names }) {
  if (!mulligan?.initial?.length && !mulligan?.after?.length) return null;
  return (
    <CabinetSection id="cabinet-game-hand" title="Стартовая рука">
      <div className="player-cabinet-hands">
        {mulligan.initial?.length ? <Hand title="Предложено" cardIds={mulligan.initial} names={names} replaced={mulligan.replaced} /> : null}
        {mulligan.after?.length ? <Hand title="После замены" cardIds={mulligan.after} names={names} /> : null}
      </div>
    </CabinetSection>
  );
}

/** Cards the server did not name with their cost, newer than its card data: a plain list. */
function CardNames({ cardIds, names }: { cardIds: readonly string[]; names: Names }) {
  return (
    <ul className="player-cabinet-cardlist">
      {cardCounts(cardIds).map(({ cardId, count }) => (
        <li key={cardId}><span>{names[cardId] ?? 'Неизвестная карта'}</span>{count > 1 ? <small aria-label={`${count} копии`}>×{count}</small> : null}</li>
      ))}
    </ul>
  );
}

/** A list of the cards the app saw: the named ones as a deck, the rest by name, so none is lost. */
function SeenCards({ named, cardIds, names }: { named: DeckCards; cardIds: readonly string[]; names: Names }) {
  const unnamed = cardIds.filter(cardId => !named.some(card => card.cardId === cardId));
  return (
    <>
      {named.length ? <CabinetDeckList cards={named} /> : null}
      {unnamed.length ? <CardNames cardIds={unnamed} names={names} /> : null}
    </>
  );
}

function OwnDeck({ answer, game }: { answer: GameDetailAnswer; game: DuelGame }) {
  const cards = answer.decks?.own ?? [];
  const code = game.mode === 'arena' ? game.arena.deckCode : game.constructed.deckCode;
  const { finalDeck } = game.cardLists;
  if (!cards.length && !finalDeck.length && !code) return null;
  return (
    <CabinetSection id="cabinet-game-deck" title="Моя колода" actions={code ? <CopyCode code={code} /> : null}>
      {/* A deck code is the whole deck; the ids in it may differ from the ones the app saw. */}
      <SeenCards named={cards} cardIds={code && cards.length ? [] : finalDeck} names={answer.cards} />
    </CabinetSection>
  );
}

/** Under the numbers of a Standard, Wild or Arena game: the links, the run, the hand and both decks. */
export function CabinetGameDuel({ answer, game }: { answer: GameDetailAnswer; game: DuelGame }) {
  const { opponentCards, mulligan } = game.cardLists;
  return (
    <>
      {game.mode === 'arena' ? (answer.run?.length ? <ArenaRun run={answer.run} gameId={game.id} /> : null) : (
        <div className="player-cabinet-game-links">
          <a className="player-cabinet-link" href={cabinetPath({ section: game.mode, deckId: game.deckId })}>Статистика колоды<ArrowRight size={15} aria-hidden="true" /></a>
          <a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { mode: game.mode, deckId: game.deckId })}>Все игры этой колодой<ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      )}
      <Mulligan mulligan={mulligan} names={answer.cards} />
      {opponentCards.length ? (
        <CabinetSection id="cabinet-game-opponent" title="Карты соперника" description="Что он успел сыграть.">
          <SeenCards named={answer.decks?.opponent ?? []} cardIds={opponentCards} names={answer.cards} />
        </CabinetSection>
      ) : null}
      <OwnDeck answer={answer} game={game} />
    </>
  );
}
