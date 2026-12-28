import { PlayCircle } from 'lucide-react';
import type { HistoryGame } from '../../model/cabinet';
import { gamePath } from '../../model/cabinetRoutes';
import { CLASS_LABELS, MODE_LABELS, cardImageUrl, classIconUrl, formatGameDate, formatNumber, formatSigned, rankLabel } from '../../model/format';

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

/**
 * One game in a list: the whole row opens `/me/games/<id>/`; «Повтор» opens
 * the web replay when the account uploaded one. Used by Обзор and История игр.
 * `opponentFirst` (one deck's games) names the opponent instead of the deck
 * every row would repeat. Its columns follow the list's own width
 * (`.player-cabinet-games` is a size container), not the window's.
 */
export function CabinetGameRow({ game, names, opponentFirst = false }: { game: HistoryGame; names: Record<string, string>; opponentFirst?: boolean }) {
  const row = describe(game, names, opponentFirst);
  return (
    <li className="player-cabinet-game" data-result={row.tone}>
      <a className="player-cabinet-game__main" href={gamePath(game.id)}>
        <img className={row.portrait ? 'player-cabinet-game__portrait' : 'player-cabinet-game__class'} src={row.art} alt="" width={40} height={40}
          loading="lazy" decoding="async" />
        <span className="player-cabinet-game__what">
          <strong>{row.title}</strong>
          <small>{row.detail}</small>
        </span>
        <span className="player-cabinet-game__outcome">{row.outcome}</span>
        <span className="player-cabinet-game__after">{row.after ?? ''}</span>
        <time className="player-cabinet-game__time" dateTime={new Date(game.startedAt).toISOString()}>{formatGameDate(game.startedAt)}</time>
      </a>
      {game.replayId ? (
        <a className="player-cabinet-game__replay" href={`/replay/${encodeURIComponent(game.replayId)}/`} aria-label={`Повтор: ${row.title}`}>
          <PlayCircle size={16} aria-hidden="true" /><span>Повтор</span>
        </a>
      ) : null}
    </li>
  );
}
