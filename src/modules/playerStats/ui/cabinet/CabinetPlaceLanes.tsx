import { gamePath } from '../../model/cabinetRoutes';
import { cardImageUrl, formatNumber, formatPercent, pluralGames } from '../../model/format';
import type { BattlegroundsStats } from '../../model/stats';

/**
 * One lane per place: the heroes that finished there, newest first, as many as
 * fit the line, with the share of games on the right. A portrait opens its
 * game; the keyboard and screen readers get the same games from the history,
 * so the portraits are not a hundred tab stops.
 */
export function CabinetPlaceLanes({ counts, games, names }: {
  counts: readonly number[]; games: NonNullable<BattlegroundsStats['placeGames']>; names: Record<string, string>;
}) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const topHalf = counts.length / 2;
  return (
    <ol className="player-cabinet-lanes" aria-label="Распределение мест">
      {counts.map((count, index) => {
        const share = total ? Math.round((count / total) * 1_000) / 10 : 0;
        return (
          <li key={index} data-top={index < topHalf || undefined}>
            <strong aria-label={`${index + 1}-е место`}>{index + 1}</strong>
            <span className="player-cabinet-lanes__games" aria-hidden="true">
              {(games[index] ?? []).map(game => (
                <a key={game.id} href={gamePath(game.id)} tabIndex={-1} title={names[game.heroCardId]}>
                  <img src={cardImageUrl(game.heroCardId)} alt="" width={34} height={34} loading="lazy" decoding="async" />
                </a>
              ))}
            </span>
            <span className="player-cabinet-lanes__share"><b>{formatPercent(share)}</b><small title={pluralGames(count)}>{formatNumber(count)}</small></span>
          </li>
        );
      })}
    </ol>
  );
}
