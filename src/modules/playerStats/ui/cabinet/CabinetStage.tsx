import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BoardCardMeta } from '../../../../shared/ui/minionBoardModel';
import type { HistoryGame } from '../../model/cabinet';
import { gamePath } from '../../model/cabinetRoutes';
import { deckTitle } from '../../model/deckNames';
import { CLASS_LABELS, cardImageUrl, formatDuration, formatGameDate, formatNumber, formatSigned, rankLabel } from '../../model/format';
import type { BoardMinion, HearthstoneClass } from '../../model/stats';
import { MinionBoard } from '../MinionBoard';
import './CabinetStage.css';

type Names = Record<string, string>;
const variantUrl = (cardId: string, variant: 'small' | 'medium') => `/api/card-image/${encodeURIComponent(cardId)}/${variant}.webp`;
const listed = (cards: readonly string[], names: Names) => cards.map(cardId => names[cardId]).filter(Boolean).join(', ');

/** The cards a deck is known by, small: the upper half of each card with its cost. Nothing for a deck without cards. */
export function CabinetCardRow({ cards, names }: { cards: readonly string[] | undefined; names: Names }) {
  if (!cards?.length) return null;
  return (
    <span className="player-cabinet-cardrow" role="img" aria-label={`Карты колоды: ${listed(cards, names)}`}>
      {cards.map(cardId => (
        <span key={cardId} title={names[cardId]}>
          <img src={variantUrl(cardId, 'small')} alt="" width={180} height={248} loading="lazy" decoding="async" />
        </span>
      ))}
    </span>
  );
}

/** The same cards whole, side by side: the stage of a deck, a run or a game. */
function CardFan({ cards, names }: { cards: readonly string[]; names: Names }) {
  return (
    <ul className="player-cabinet-fan" aria-label="Карты колоды">
      {cards.map(cardId => (
        <li key={cardId}>
          <img src={variantUrl(cardId, 'small')} srcSet={`${variantUrl(cardId, 'small')} 180w, ${variantUrl(cardId, 'medium')} 300w`}
            sizes="(max-width: 767px) 24vw, 150px" alt={names[cardId] ?? ''} width={180} height={248} decoding="async" />
        </li>
      ))}
    </ul>
  );
}

export type StageVisual = { cards?: readonly string[]; names: Names; board?: readonly BoardMinion[]; cardMeta?: Record<string, BoardCardMeta> };

/**
 * The page's one large plate: a deck, a run or a board worth looking at, with
 * its number and the way to it. The art behind is the class of the deck, or
 * the hero of a Battlegrounds game.
 */
export function CabinetStage({ id, title, name, figure, tone, facts, link, playerClass, heroCardId, visual }: {
  id: string; title: string; name: string; figure: string; tone?: 'better' | 'worse'; facts: ReadonlyArray<string | null | undefined>;
  link?: { href: string; label: string } | null; playerClass?: HearthstoneClass; heroCardId?: string; visual: StageVisual;
}) {
  const shown: ReactNode = visual.board?.length ? <MinionBoard board={visual.board} names={visual.names} cardMeta={visual.cardMeta} />
    : visual.cards?.length ? <CardFan cards={visual.cards} names={visual.names} /> : null;
  return (
    <section className="player-cabinet-stage" aria-labelledby={`${id}-title`} id={id} data-bare={shown ? undefined : true}>
      {playerClass ? <img className="player-cabinet-stage__art" src={`/archetype-art/classes/${playerClass.toLowerCase()}-960.webp`} alt=""
        width={960} height={540} decoding="async" /> : null}
      <div className="player-cabinet-stage__text">
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="player-cabinet-stage__figure" data-tone={tone}>{figure}</p>
        <p className="player-cabinet-stage__name">
          {heroCardId ? <img src={cardImageUrl(heroCardId)} alt="" width={44} height={44} decoding="async" /> : null}<strong>{name}</strong>
        </p>
        <ul className="player-cabinet-stage__facts">{facts.filter(Boolean).map(fact => <li key={fact}>{fact}</li>)}</ul>
        {link ? <a className="player-cabinet-link" href={link.href}>{link.label}<ArrowRight size={15} aria-hidden="true" /></a> : null}
      </div>
      {shown ? <div className="player-cabinet-stage__visual">{shown}</div> : null}
    </section>
  );
}

const RESULT = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' } as const;
const TONE = { win: 'better', loss: 'worse', tie: undefined } as const;

/** The newest game of the account as the stage of «Обзор». */
export function CabinetLastGame({ game, names, cardMeta }: { game: HistoryGame; names: Names; cardMeta?: Record<string, BoardCardMeta> }) {
  const link = { href: gamePath(game.id), label: 'Открыть игру' };
  const when = `${formatGameDate(game.startedAt)}, ${formatDuration(game.durationSeconds)}`;
  const base = { id: 'cabinet-last-game', title: 'Последняя игра', tone: TONE[game.result], link };
  if (game.mode === 'battlegrounds') {
    const rating = game.ratingAfter === null ? null
      : `Рейтинг ${formatNumber(game.ratingAfter)}${game.delta === null ? '' : ` (${formatSigned(game.delta)})`}`;
    return <CabinetStage {...base} name={names[game.heroCardId] ?? 'Герой'} heroCardId={game.heroCardId} figure={`${game.placement}-е место`}
      facts={[when, rating]} visual={{ board: game.board, names, cardMeta }} />;
  }
  const against = game.mode === 'arena' ? null : game.opponentArchetype;
  const rank = game.mode === 'arena' || !game.ranked ? null : game.rank ?? game.rankAfter;
  return <CabinetStage {...base} name={game.mode === 'arena' ? CLASS_LABELS[game.playerClass] : deckTitle(game)} playerClass={game.playerClass}
    figure={RESULT[game.result]} facts={[`Соперник: ${against ?? CLASS_LABELS[game.opponentClass]}`, when, rank && rankLabel(rank)]}
    visual={{ cards: game.keyCards, names }} />;
}
