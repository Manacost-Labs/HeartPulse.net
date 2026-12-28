import { PlayCircle } from 'lucide-react';
import { pluralRu } from '../../../../shared/text/pluralRu';
import type { BoardCardMeta } from '../../../../shared/ui/minionBoardModel';
import type { HistoryGame } from '../../model/cabinet';
import { gamePath } from '../../model/cabinetRoutes';
import { CLASS_LABELS, MODE_LABELS, cardImageUrl, classIconUrl, formatDuration, formatGameDate, formatGameTime, formatNumber, formatSigned, rankLabel } from '../../model/format';
import { MinionBoard } from '../MinionBoard';
import { CabinetCardRow } from './CabinetStage';

const RESULT = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' } as const;

/** The rank of a ranked game; nothing for Casual or when the app did not read it. */
function rankOf(game: Extract<HistoryGame, { mode: 'standard' | 'wild' }>): string | null {
  const rank = game.ranked ? game.rank ?? game.rankAfter : null;
  return rank ? rankLabel(rank) : null;
}

function describe(game: HistoryGame, names: Record<string, string>, opponentFirst: boolean) {
  if (game.mode === 'battlegrounds') {
    return {
      art: cardImageUrl(game.heroCardId),
      portrait: true,
      title: names[game.heroCardId] ?? 'Герой',
      detail: `${MODE_LABELS.battlegrounds}${game.duos ? ', дуо' : ''}`,
      outcome: `${game.placement}-е место`,
      tone: game.result,
      after: game.ratingAfter === null ? null
        : `${formatNumber(game.ratingAfter)}${game.delta === null ? '' : ` (${formatSigned(game.delta)})`}`,
    };
  }
  const title = game.mode === 'arena' ? CLASS_LABELS[game.playerClass] : game.deckName ?? game.archetype ?? CLASS_LABELS[game.playerClass];
  const opponent = game.mode === 'arena' ? CLASS_LABELS[game.opponentClass] : game.opponentArchetype ?? CLASS_LABELS[game.opponentClass];
  if (opponentFirst && game.mode !== 'arena') {
    return {
      art: classIconUrl(game.opponentClass),
      portrait: false,
      title: `Против: ${opponent}`,
      detail: `${MODE_LABELS[game.mode]}${game.ranked ? ', рейтинговая' : ', обычная'}`,
      outcome: RESULT[game.result],
      tone: game.result,
      after: rankOf(game),
    };
  }
  return {
    art: classIconUrl(game.playerClass),
    portrait: false,
    title,
    detail: `${game.mode === 'arena' ? `${game.underground ? 'Подпольная арена' : MODE_LABELS.arena}, игра ${game.gameNumber}` : MODE_LABELS[game.mode]}, против: ${opponent}`,
    outcome: RESULT[game.result],
    tone: game.result,
    after: game.mode === 'arena' ? null : rankOf(game),
  };
}

/** «12 ходов, уровень 6, 26 мин». */
function facts(game: HistoryGame): string {
  return [game.turns === null ? null : `${game.turns} ${pluralRu(game.turns, 'ход', 'хода', 'ходов')}`,
    game.mode === 'battlegrounds' && game.tavernTier ? `уровень ${game.tavernTier}` : null, formatDuration(game.durationSeconds)].filter(Boolean).join(', ');
}

function Art({ game, names, cardMeta }: { game: HistoryGame; names: Record<string, string>; cardMeta?: Record<string, BoardCardMeta> }) {
  return (
    <span className="player-cabinet-game__art">
      {game.mode === 'battlegrounds' ? <MinionBoard board={game.board ?? []} names={names} cardMeta={cardMeta} size="sm" />
        : <CabinetCardRow cards={game.keyCards} names={names} />}
    </span>
  );
}

/**
 * One game in a list: the whole row opens `/me/games/<id>/`; «Повтор» opens
 * the web replay when the account uploaded one. Used by Обзор and История игр.
 * `opponentFirst` (one deck's games) names the opponent instead of the deck
 * every row would repeat. `art` adds the final board or the deck's cards and
 * the length of the game; `timeOnly` is for a list under the name of its day.
 * Its columns follow the list's own width (`.player-cabinet-games` is a size
 * container), not the window's.
 */
export function CabinetGameRow({ game, names, cardMeta, opponentFirst = false, art = false, timeOnly = false }: {
  game: HistoryGame; names: Record<string, string>; cardMeta?: Record<string, BoardCardMeta>; opponentFirst?: boolean; art?: boolean; timeOnly?: boolean;
}) {
  const row = describe(game, names, opponentFirst);
  return (
    <li className="player-cabinet-game" data-result={row.tone} data-art={art || undefined}>
      <a className="player-cabinet-game__main" href={gamePath(game.id)}>
        <img className={row.portrait ? 'player-cabinet-game__portrait' : 'player-cabinet-game__class'} src={row.art} alt="" width={40} height={40}
          loading="lazy" decoding="async" />
        <span className="player-cabinet-game__what">
          <strong>{row.title}</strong>
          <small>{row.detail}</small>
          {art ? <small>{facts(game)}</small> : null}
        </span>
        {art ? <Art game={game} names={names} cardMeta={cardMeta} /> : null}
        <span className="player-cabinet-game__outcome">{row.outcome}</span>
        <span className="player-cabinet-game__after">{row.after ?? ''}</span>
        <time className="player-cabinet-game__time" dateTime={new Date(game.startedAt).toISOString()}>{(timeOnly ? formatGameTime : formatGameDate)(game.startedAt)}</time>
      </a>
      {game.replayId ? (
        <a className="player-cabinet-game__replay" href={`/replay/${encodeURIComponent(game.replayId)}/`} aria-label={`Повтор: ${row.title}`}>
          <PlayCircle size={16} aria-hidden="true" /><span>Повтор</span>
        </a>
      ) : null}
    </li>
  );
}
