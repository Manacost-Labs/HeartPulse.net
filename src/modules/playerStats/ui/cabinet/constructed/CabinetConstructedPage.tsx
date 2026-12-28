import { useMemo, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { latestFilters } from '../../../api/cabinetRequests';
import { useConstructedStats, useGameHistory } from '../../../hooks/cabinetData';
import { useCabinetFilters } from '../../../hooks/useCabinetFilters';
import type { GameHistoryPage } from '../../../model/cabinet';
import { cabinetHref, type CabinetFilters as Filters } from '../../../model/cabinetRoutes';
import { cabinetDeckRows, firstCoinSplit, type CabinetDeckRow } from '../../../model/constructedCabinet';
import { winrateTone } from '../../../model/profileView';
import { pluralRu } from '../../../../../shared/text/pluralRu';
import { MODE_LABELS, formatDuration, formatNumber, formatPercent, formatPlayedDay, formatRecord, pluralGames, rankLabel } from '../../../model/format';
import type { ConstructedStats } from '../../../model/stats';
import { RankTimeline } from '../../RankTimeline';
import { CabinetGameRow } from '../CabinetGameRow';
import { CabinetEmpty, CabinetError, CabinetFilters, CabinetKpis, CabinetPageHeader, CabinetSection, CabinetSkeleton, type CabinetKpi } from '../CabinetParts';
import { CabinetDeckTable, toneWord } from './CabinetDeckTable';
import { CabinetStage } from '../CabinetStage';
import { CabinetBreakdown } from './CabinetBreakdown';
import './CabinetConstructed.css';

type Format = 'standard' | 'wild';
/** Rows of «Последние игры» on a mode or deck page; the rest is one link away in История игр. */
const LATEST_ROWS = 10;

/**
 * The constructed answer's numbers in one row of tiles; a number without data
 * is left out. A deck page leaves out the rank: it belongs to the account, not the deck.
 */
export function constructedMetrics(stats: Pick<ConstructedStats, 'games' | 'summary'>, { rank = true } = {}): CabinetKpi[] {
  const { summary } = stats;
  const metrics: CabinetKpi[] = [
    { label: 'Винрейт', value: formatPercent(summary.winrate), tone: toneWord(winrateTone(summary.winrate)),
      caption: formatRecord({ games: stats.games, wins: summary.wins, ties: summary.ties }) },
    { label: 'Игр', value: formatNumber(stats.games), caption: summary.rankedGames < stats.games ? `рейтинговых ${formatNumber(summary.rankedGames)}` : undefined },
  ];
  if (rank && summary.currentRank) {
    const best = rankLabel(summary.bestRank);
    metrics.push({ label: 'Последний ранг', value: rankLabel(summary.currentRank), caption: best !== rankLabel(summary.currentRank) ? `лучший: ${best}` : undefined });
  }
  for (const side of firstCoinSplit(summary)) {
    metrics.push({ label: side.label, value: formatPercent(side.rate), tone: toneWord(side.tone), caption: formatRecord(side) });
  }
  // One result is no streak yet.
  if (summary.streak && summary.streak.games > 1) {
    const { result, games } = summary.streak;
    metrics.push({ label: 'Серия сейчас', tone: result === 'win' ? 'better' : 'worse', value: `${games} ${result === 'win'
      ? pluralRu(games, 'победа', 'победы', 'побед') : pluralRu(games, 'поражение', 'поражения', 'поражений')}` });
  }
  if (summary.averageDurationSeconds !== null) {
    metrics.push({ label: 'Средняя игра', value: formatDuration(summary.averageDurationSeconds),
      caption: summary.averageTurns === null ? undefined : `${formatNumber(summary.averageTurns, 1)} хода` });
  }
  metrics.push({ label: 'Время в игре', value: formatDuration(summary.timePlayedSeconds) });
  return metrics;
}

/** Why the «в среднем» numbers are missing: the paid section's subscription (Wild uses Standard's) or a source down. */
export function CabinetCompareNote({ availability }: { availability: ConstructedStats['global']['availability'] }) {
  if (availability === 'subscription') {
    return <p className="player-cabinet-muted">Сравнение со всеми игроками открывает <a className="player-cabinet-link" href="/?login#account-access">подписка на разделы Стандарта</a>.</p>;
  }
  return availability === 'unavailable' ? <p className="player-cabinet-muted">Общая статистика сейчас недоступна, поэтому сравнения скрыты.</p> : null;
}

/** «Последние игры» of a mode or a deck from the game history: rows open `/me/games/<id>/`; a deck's rows name the opponent. */
export function CabinetLatestGames({ id, title, history, allHref, allLabel, opponentFirst = false }: {
  id: string; title: string; history: { data: GameHistoryPage | null; status: string; retry: () => void; message?: string }; allHref: string;
  allLabel: string; opponentFirst?: boolean;
}) {
  const games = history.data?.games.slice(0, LATEST_ROWS) ?? [];
  return (
    <CabinetSection id={id} title={title}
      actions={<a className="player-cabinet-link" href={allHref}>{allLabel}<ArrowRight size={15} aria-hidden="true" /></a>}>
      {history.status === 'error' && !history.data ? <CabinetError message={history.message ?? 'Не удалось загрузить игры'} onRetry={history.retry} />
        : !history.data ? <CabinetSkeleton blocks={1} />
          : games.length ? (
            <ul className="player-cabinet-games">
              {games.map(game => <CabinetGameRow key={game.id} game={game} names={history.data?.cards ?? {}} art={!opponentFirst} opponentFirst={opponentFirst} />)}
            </ul>
          ) : <p className="player-cabinet-muted">Игр нет.</p>}
    </CabinetSection>
  );
}

/** The deck played most in the period, with the cards it is known by. */
function FavouriteDeck({ deck, format, filters, names }: { deck: CabinetDeckRow | undefined; format: Format; filters: Filters; names: Record<string, string> }) {
  if (!deck?.keyCards?.length) return null;
  return <CabinetStage id="cabinet-constructed-stage" title="Самая частая колода" name={deck.title} playerClass={deck.playerClass}
    figure={formatPercent(deck.rate)} tone={toneWord(deck.tone, deck.low)}
    facts={[deck.subtitle, `${pluralGames(deck.games)}, ${deck.record}`, `Последняя игра ${formatPlayedDay(deck.lastPlayedAt)}`]}
    link={deck.id ? { href: cabinetHref({ section: format, deckId: deck.id }, { period: filters.period }), label: 'Открыть колоду' } : null}
    visual={{ cards: deck.keyCards, names }} />;
}

/**
 * The body of `/me/standard/` and `/me/wild/` for one answer: numbers, rank
 * line, decks, matchups, the win rate split every way and the latest games.
 * `matchupGrid` is the heat grid of the account's statistics views
 * (`src/features/playerStats`), passed in by the page's composition.
 */
export function CabinetConstructedBody({ stats, format, filters, history, matchupGrid }: {
  stats: ConstructedStats; format: Format; filters: Filters;
  history: { data: GameHistoryPage | null; status: string; retry: () => void; message?: string };
  matchupGrid?: (stats: ConstructedStats) => ReactNode;
}) {
  const decks = useMemo(() => cabinetDeckRows(stats), [stats]);
  const compare = stats.global.availability === 'available';
  return (
    <>
      <FavouriteDeck deck={decks[0]} format={format} filters={filters} names={stats.cards ?? {}} />
      <CabinetSection id="cabinet-constructed-summary" title="Результаты за период" lead>
        <CabinetKpis items={constructedMetrics(stats)} />
      </CabinetSection>
      {stats.rankSeries.length > 1 ? (
        <CabinetSection id="cabinet-constructed-rank" title="Прогресс по рангу"
          description="До 500 последних рейтинговых игр.">
          <RankTimeline points={stats.rankSeries} />
        </CabinetSection>
      ) : null}
      <CabinetSection id="cabinet-constructed-decks" title="Мои колоды">
        <CabinetCompareNote availability={stats.global.availability} />
        <CabinetDeckTable rows={decks} names={stats.cards ?? {}} format={format} period={filters.period} compare={compare} />
      </CabinetSection>
      {matchupGrid && stats.opponentClasses.length ? (
        <CabinetSection id="cabinet-constructed-matchups" title="Ваш класс против классов соперников"
          description="Цвет — винрейт выше или ниже 50%, без цвета — меньше 5 игр.">
          <div className="player-cabinet-heat">{matchupGrid(stats)}</div>
        </CabinetSection>
      ) : null}
      <CabinetBreakdown stats={stats} period={filters.period} />
      <CabinetLatestGames id="cabinet-constructed-latest" title="Последние игры" history={history}
        allHref={cabinetHref({ section: 'games' }, { mode: format, period: filters.period })} allLabel="Вся история" />
    </>
  );
}

/** `/me/standard/` or `/me/wild/` (docs/specs/player-stats-pages.md «Стандарт / Вольный»). */
export function CabinetConstructedPage({ format, matchupGrid }: { format: Format; matchupGrid?: (stats: ConstructedStats) => ReactNode }) {
  const { filters, setFilters } = useCabinetFilters();
  const stats = useConstructedStats(format, filters);
  const history = useGameHistory(filters && latestFilters({ period: filters.period, mode: format }));
  return (
    <>
      <CabinetPageHeader title={MODE_LABELS[format]} />
      {filters ? <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })} /> : null}
      <div className="player-cabinet-stack" aria-busy={stats.status === 'loading' || undefined}>
        {stats.status === 'error' ? <CabinetError message={stats.message} onRetry={stats.retry} /> : null}
        {stats.data && filters ? (stats.data.games > 0
          ? <CabinetConstructedBody stats={stats.data} format={format} filters={filters} history={history} matchupGrid={matchupGrid} />
          : <CabinetEmpty title={filters.period === 'all' ? 'В этом режиме пока нет игр' : 'За выбранный период игр нет'}
            resetHref={filters.period === 'all' ? undefined : cabinetHref({ section: format })} />)
          : stats.status === 'error' ? null : <CabinetSkeleton />}
      </div>
    </>
  );
}
