import { ArrowRight } from 'lucide-react';
import { useBattlegroundsStats } from '../../hooks/cabinetData';
import { useCabinetFilters } from '../../hooks/useCabinetFilters';
import { battlegroundsGamesAsHistory } from '../../model/cabinetBattlegrounds';
import { cabinetHref, gamePath, type CabinetFilters as Filters } from '../../model/cabinetRoutes';
import { formatDuration, formatNumber, formatPercent, formatPlayedDay, formatSigned } from '../../model/format';
import type { BattlegroundsStats } from '../../model/stats';
import { PlacementBars } from '../PlacementBars';
import { RatingTimeline } from '../RatingTimeline';
import { CabinetGameRow } from './CabinetGameRow';
import { useBattlegroundsQueue, useCabinet } from './CabinetContext';
import { CabinetGlobalNote, CabinetHeroTable, signTone } from './CabinetBattlegroundsParts';
import { CabinetPlaceLanes } from './CabinetPlaceLanes';
import { CabinetStage } from './CabinetStage';
import { CabinetEmpty, CabinetError, CabinetFilters, CabinetKpis, CabinetPageHeader, CabinetSection, CabinetSkeleton, type CabinetKpi } from './CabinetParts';

function summaryKpis(stats: BattlegroundsStats): CabinetKpi[] {
  const { summary } = stats;
  const items: CabinetKpi[] = [
    { label: 'Игр', value: formatNumber(stats.games) },
    { label: 'Среднее место', value: formatNumber(summary.averagePlacement, 2) },
    { label: stats.duos ? 'Топ-2' : 'Топ-4', value: formatPercent(summary.top4Rate) },
    { label: 'Первых мест', value: formatNumber(summary.firstPlaces) },
  ];
  if (summary.currentRating !== null) items.push({ label: 'Рейтинг сейчас', value: formatNumber(summary.currentRating) });
  if (summary.ratingChange !== null) {
    items.push({ label: 'Изменение', value: formatSigned(summary.ratingChange), tone: signTone(summary.ratingChange) });
  }
  // The best rating equal to the current one would show the same number twice.
  if (summary.highestRating !== null && summary.highestRating !== summary.currentRating) items.push({ label: 'Лучший рейтинг', value: formatNumber(summary.highestRating) });
  items.push({ label: 'В игре', value: formatDuration(summary.timePlayedSeconds) });
  return items;
}

/** The strongest final board of the period and the way to its game. */
function StrongestTable({ stats }: { stats: BattlegroundsStats }) {
  const { strongest } = stats;
  if (!strongest) return null;
  return <CabinetStage id="bg-strongest" title="Самый сильный стол" name={stats.cards[strongest.heroCardId] ?? 'Герой'} heroCardId={strongest.heroCardId}
    figure={`${strongest.placement}-е место`}
    facts={[formatPlayedDay(strongest.startedAt), strongest.tavernTier ? `Уровень таверны ${strongest.tavernTier}` : null,
      strongest.rating === null ? null : `Рейтинг ${formatNumber(strongest.rating)}${strongest.delta === null ? '' : ` (${formatSigned(strongest.delta)})`}`]}
    link={{ href: gamePath(strongest.id), label: 'Открыть игру' }} visual={{ board: strongest.board, names: stats.cards, cardMeta: stats.cardMeta }} />;
}

/** The page body for one answer; exported for the markup tests and Storybook. */
export function CabinetBattlegroundsBody({ stats, filters }: { stats: BattlegroundsStats; filters: Filters }) {
  const { modes } = useCabinet();
  // The history's absent `duos` means both, so «Вся история» names Solo explicitly.
  const bracket = { period: filters.period, duos: stats.duos };
  if (!stats.games) {
    return modes.battlegrounds ? <CabinetEmpty title="За выбранный период игр нет" resetHref={cabinetHref({ section: 'battlegrounds' })} />
      : <CabinetEmpty title="В этом режиме пока нет игр" text="Сыграйте с запущенным приложением Hearthpulse, и игры появятся здесь." />;
  }
  const withGlobal = stats.global.availability === 'available';
  const { placements, averagePlacement } = stats.summary;
  const lanes = stats.placeGames?.some(games => games.length > 0) ? stats.placeGames : null;
  return (
    <>
      <StrongestTable stats={stats} />
      <CabinetSection id="bg-summary" title="Результаты за период" lead>
        <CabinetKpis items={summaryKpis(stats)} label="Итоги Полей сражений" />
      </CabinetSection>
      <div className="player-cabinet-pair">
        <CabinetSection id="bg-places" title="Распределение мест"
          description={lanes ? undefined : 'Черта — среднее место.'}>
          {lanes ? <CabinetPlaceLanes counts={placements} games={lanes} names={stats.cards} />
            : <PlacementBars counts={placements} average={averagePlacement} label="Распределение мест" />}
        </CabinetSection>
        {stats.ratingSeries.length > 1 ? (
          <CabinetSection id="bg-rating" title="Рейтинг по играм">
            <RatingTimeline points={stats.ratingSeries} names={stats.cards} cardMeta={stats.cardMeta} />
          </CabinetSection>
        ) : null}
      </div>
      <CabinetSection id="bg-heroes" title="Ваши герои">
        <CabinetGlobalNote availability={stats.global.availability} />
        <CabinetHeroTable heroes={stats.heroes} names={stats.cards} duos={stats.duos} withGlobal={withGlobal} filters={filters} />
      </CabinetSection>
      <CabinetSection id="bg-latest" title="Последние игры"
        actions={<a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { ...bracket, mode: 'battlegrounds' })}>
          Вся история<ArrowRight size={15} aria-hidden="true" /></a>}>
        <ul className="player-cabinet-games">
          {battlegroundsGamesAsHistory(stats).map(game => <CabinetGameRow key={game.id} game={game} names={stats.cards} cardMeta={stats.cardMeta} art />)}
        </ul>
      </CabinetSection>
    </>
  );
}

/** `/me/battlegrounds/`: summary, places, rating, heroes and latest games (docs/specs/player-stats-pages.md «Поля сражений»). */
export function CabinetBattlegroundsPage() {
  const { filters, setFilters } = useCabinetFilters();
  const { duos, setDuos } = useBattlegroundsQueue(filters, setFilters);
  const stats = useBattlegroundsStats(filters && { period: filters.period, mmr: filters.mmr, duos });
  // The bracket only changes the comparison, so it is offered only while the comparison is shown.
  const withGlobal = stats.data?.global.availability === 'available';
  return (
    <>
      <CabinetPageHeader title="Поля сражений" />
      {filters ? (
        <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })}
          duos={duos} onDuos={setDuos}
          mmr={filters.mmr} onMmr={withGlobal ? mmr => setFilters({ mmr }) : undefined} />
      ) : null}
      <div className="player-cabinet-stack" aria-busy={stats.status === 'loading' || undefined}>
        {stats.status === 'error' ? <CabinetError message={stats.message} onRetry={stats.retry} /> : null}
        {stats.data && filters ? <CabinetBattlegroundsBody stats={stats.data} filters={filters} />
          : stats.status === 'error' ? null : <CabinetSkeleton blocks={4} />}
      </div>
    </>
  );
}
