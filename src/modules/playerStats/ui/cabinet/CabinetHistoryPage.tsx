import { useMemo, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useGameHistory } from '../../hooks/cabinetData';
import { useCabinetFilters } from '../../hooks/useCabinetFilters';
import type { GameHistoryPage } from '../../model/cabinet';
import { historyDayGroups, historyFilters, historyNarrowed, pageWindow, type HistoryDayGroup } from '../../model/cabinetGames';
import { cabinetHref, type CabinetFilters as Filters } from '../../model/cabinetRoutes';
import { CLASS_LABELS, formatHistoryDay, formatNumber, pluralGames } from '../../model/format';
import { CabinetGameRow } from './CabinetGameRow';
import { CabinetHistoryFilters } from './CabinetHistoryFilters';
import { CabinetEmpty, CabinetError, CabinetPageHeader, CabinetSection, CabinetSkeleton } from './CabinetParts';
import './CabinetGames.css';

function Pagination({ filters, totalPages, onPage }: { filters: Filters; totalPages: number; onPage: (page: number) => void }) {
  if (totalPages <= 1) return null;
  const page = Math.min(filters.page, totalPages);
  const link = (target: number) => ({
    href: cabinetHref({ section: 'games' }, { ...filters, page: target }),
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      onPage(target);
    },
  });
  return (
    <nav className="player-cabinet-pages" aria-label="Страницы истории">
      {page > 1 ? <a {...link(page - 1)} rel="prev"><ChevronLeft size={16} aria-hidden="true" />Назад</a> : null}
      <ol>
        {pageWindow(page, totalPages).map((value, index) => (value === null
          ? <li key={`gap-${index}`} aria-hidden="true">…</li>
          : <li key={value}><a {...link(value)} aria-current={value === page ? 'page' : undefined} aria-label={`Страница ${value}`}>{value}</a></li>))}
      </ol>
      {page < totalPages ? <a {...link(page + 1)} rel="next">Вперёд<ChevronRight size={16} aria-hidden="true" /></a> : null}
    </nav>
  );
}

/** «3 игры, 2–0, среднее место 4,5»: a place is neither a win nor a loss. */
function daySummary({ games, wins, losses, averagePlacement }: NonNullable<HistoryDayGroup['summary']>): string {
  return [pluralGames(games), wins + losses > 0 ? `${wins}–${losses}` : null,
    averagePlacement === null ? null : `среднее место ${formatNumber(averagePlacement, 1)}`].filter(Boolean).join(', ');
}

function Games({ history }: { history: GameHistoryPage }) {
  const row = (inDay: boolean) => (game: GameHistoryPage['games'][number]) =>
    <CabinetGameRow key={game.id} game={game} names={history.cards} cardMeta={history.cardMeta} art timeOnly={inDay} />;
  const days = historyDayGroups(history);
  if (!days) return <ul className="player-cabinet-games">{history.games.map(row(false))}</ul>;
  return days.map(({ day, games, summary }) => (
    <section key={day} className="player-cabinet-day" aria-labelledby={`day-${day}`}>
      <header><h3 id={`day-${day}`}>{formatHistoryDay(day)}</h3>{summary ? <p>{daySummary(summary)}</p> : null}</header>
      <ul className="player-cabinet-games">{games.map(row(true))}</ul>
    </section>
  ));
}

/** One answer of the history: the count, the rows and the pages. */
export function CabinetHistoryBody({ history, filters, onPage }: { history: GameHistoryPage; filters: Filters; onPage: (page: number) => void }) {
  const { totalItems, totalPages } = history.pagination;
  if (!history.games.length) {
    if (totalItems > 0) {
      return <CabinetEmpty title="На этой странице игр нет" text={<a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { ...filters, page: 1 })}>
        К первой странице</a>} />;
    }
    return historyNarrowed(filters)
      ? <CabinetEmpty title="За выбранный период игр нет" text="Под эти фильтры не подошла ни одна игра." resetHref={cabinetHref({ section: 'games' })} />
      : <CabinetEmpty title="Пока игр нет" text="Игры появятся здесь после первой партии с запущенным Hearthpulse." />;
  }
  return (
    <CabinetSection id="cabinet-history" title={history.truncated ? `Последние ${pluralGames(totalItems)}` : pluralGames(totalItems)}
      description={history.truncated ? 'Более старые игры в истории не показываются.' : undefined}>
      <Games history={history} />
      <Pagination filters={filters} totalPages={totalPages} onPage={onPage} />
    </CabinetSection>
  );
}

/** The chip names: a hero from the page's `cards`, a deck from its first row. */
function filterNames(history: GameHistoryPage | null, filters: Filters) {
  const deckGame = history?.games.find(game => (game.mode === 'standard' || game.mode === 'wild') && game.deckId === filters.deckId);
  return {
    hero: filters.heroCardId ? history?.cards[filters.heroCardId] ?? null : null,
    deck: deckGame && deckGame.mode !== 'battlegrounds' && deckGame.mode !== 'arena'
      ? deckGame.deckName ?? deckGame.archetype ?? CLASS_LABELS[deckGame.playerClass] : null,
  };
}

/** `/me/games/` (docs/specs/player-stats-pages.md «История игр»): every own game, 20 per page, filters in the address. */
export function CabinetHistoryPage() {
  const { filters: address, setFilters, setPage } = useCabinetFilters();
  const filters = useMemo(() => (address ? historyFilters(address) : null), [address]);
  const history = useGameHistory(filters);
  const goToPage = (page: number) => {
    setPage(page);
    document.getElementById('cabinet-history')?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      <CabinetPageHeader title="История игр" />
      {filters ? <CabinetHistoryFilters filters={filters} names={filterNames(history.data, filters)} setFilters={setFilters} /> : null}
      <div className="player-cabinet-stack" aria-busy={history.status === 'loading' || undefined}>
        {history.status === 'error' ? <CabinetError message={history.message} onRetry={history.retry} /> : null}
        {history.data && filters ? <CabinetHistoryBody history={history.data} filters={filters} onPage={goToPage} />
          : history.status === 'error' ? null : <CabinetSkeleton blocks={2} />}
      </div>
    </>
  );
}
