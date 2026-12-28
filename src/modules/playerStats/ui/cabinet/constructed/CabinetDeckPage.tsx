import { useMemo } from 'react';
import { latestFilters } from '../../../api/cabinetRequests';
import { useDeckStats, useGameHistory } from '../../../hooks/cabinetData';
import { useCabinetFilters } from '../../../hooks/useCabinetFilters';
import type { DeckStatsAnswer, GameHistoryPage } from '../../../model/cabinet';
import { cabinetHref, type CabinetFilters as Filters } from '../../../model/cabinetRoutes';
import {
  deckGlobalRate,
  deckWinrateLine,
  opponentArchetypeRows,
  opponentClassRows,
  type DeckLinePoint,
} from '../../../model/constructedCabinet';
import { deckSubtitle, deckTitle } from '../../../model/deckNames';
import { MODE_LABELS, formatGameDate, formatPercent, formatPlayedDay, pluralGames } from '../../../model/format';
import { GameTimeline } from '../../GameTimeline';
import { CabinetEmpty, CabinetError, CabinetFilters, CabinetKpis, CabinetPageHeader, CabinetSection, CabinetSkeleton } from '../CabinetParts';
import { CabinetCompareNote, CabinetLatestGames, constructedMetrics } from './CabinetConstructedPage';
import { CabinetCopyDeckCode } from './CabinetCopyDeckCode';
import { CabinetDeckList } from './CabinetDeckList';
import { CabinetWinrateRows } from './CabinetWinrateRows';
import './CabinetConstructed.css';

type Format = 'standard' | 'wild';
type Deck = NonNullable<DeckStatsAnswer['deck']>;
const RESULT = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' } as const;

function WinrateLine({ points }: { points: DeckLinePoint[] }) {
  return (
    <GameTimeline points={points} label={`Винрейт колоды после каждой из ${points.length} последних игр`} formatValue={value => formatPercent(Math.round(value))}
      describe={point => `${formatGameDate(point.startedAt)}: ${RESULT[point.result]}, винрейт ${formatPercent(point.value)}`}
      renderCard={point => (
        <div className="player-stats-timeline__card-head">
          <div><small>{formatGameDate(point.startedAt)}</small><strong>{formatPercent(point.value)}</strong></div>
          <dl>
            <div><dt>Итог</dt><dd data-tone={point.result === 'win' ? 'better' : 'worse'}>{RESULT[point.result]}</dd></div>
          </dl>
        </div>
      )} />
  );
}

/**
 * The body of `/me/<format>/decks/<id>/` for one answer: numbers with the
 * archetype's average, the win rate line, opponents by class (each opening
 * the deck's games against that class) and archetype, and the deck's games.
 */
export function CabinetDeckBody({ answer, deck, format, deckId, filters, history }: {
  answer: DeckStatsAnswer; deck: Deck; format: Format; deckId: string; filters: Filters;
  history: { data: GameHistoryPage | null; status: string; retry: () => void; message?: string };
}) {
  const line = useMemo(() => deckWinrateLine(deck, answer.recentGames), [deck, answer.recentGames]);
  const classes = useMemo(() => opponentClassRows(answer), [answer]);
  const archetypes = useMemo(() => opponentArchetypeRows(answer), [answer]);
  const global = answer.global.availability === 'available' ? deckGlobalRate(answer, deck) : null;
  const metrics = constructedMetrics(answer, { rank: false });
  if (global !== null) metrics.splice(1, 0, { label: 'Архетип в среднем', value: formatPercent(global), caption: 'по данным Hearthpulse' });
  const gamesHref = (opponentClass: Filters['opponentClass'] = null) =>
    cabinetHref({ section: 'games' }, { mode: format, deckId, opponentClass, period: filters.period });
  return (
    <>
      <CabinetSection id="cabinet-deck-summary" title="Результаты колоды" lead>
        <CabinetKpis items={metrics} />
        <CabinetCompareNote availability={answer.global.availability} />
      </CabinetSection>
      {answer.cardList?.length ? (
        <CabinetSection id="cabinet-deck-cards" title="Состав колоды">
          <CabinetDeckList cards={answer.cardList} />
        </CabinetSection>
      ) : null}
      {line.length ? (
        <CabinetSection id="cabinet-deck-trend" title="Винрейт колоды"
          description="После каждой из последних игр колоды, до 50.">
          <WinrateLine points={line} />
        </CabinetSection>
      ) : null}
      <CabinetSection id="cabinet-deck-classes" title="Против классов"
        description="Без цвета — меньше 5 игр.">
        <CabinetWinrateRows rows={classes} label="Винрейт против классов" href={row => gamesHref(row.playerClass)} />
      </CabinetSection>
      {archetypes.length ? (
        <CabinetSection id="cabinet-deck-archetypes" title="Против архетипов"
          description="Все игры колоды за период, где трекер узнал архетип соперника.">
          <CabinetWinrateRows rows={archetypes} label="Винрейт против архетипов" showClass />
        </CabinetSection>
      ) : null}
      <CabinetLatestGames id="cabinet-deck-games" title="Игры колоды" history={history} allHref={gamesHref()} opponentFirst
        allLabel={history.data && history.data.pagination.totalItems > 0 ? `Все ${pluralGames(history.data.pagination.totalItems)}` : 'Все игры колоды'} />
    </>
  );
}

/** `/me/<format>/decks/<deckId>/` (docs/specs/player-stats-pages.md «Deck»). `deckId` is checked by the route. */
export function CabinetDeckPage({ format, deckId }: { format: Format; deckId: string }) {
  const { filters, setFilters } = useCabinetFilters();
  const answer = useDeckStats(format, deckId, filters);
  const history = useGameHistory(filters && latestFilters({ period: filters.period, mode: format, deckId }));
  const deck = answer.data?.deck ?? null;
  const back = cabinetHref({ section: format }, { period: filters?.period });
  return (
    <>
      <CabinetPageHeader back={{ href: back, label: `${MODE_LABELS[format]}: все колоды` }} title={deck ? deckTitle(deck) : 'Колода'}
        description={deck ? [deckSubtitle(deck), `Последняя игра: ${formatPlayedDay(deck.lastPlayedAt)}`].filter(Boolean).join('. ') : undefined}
        actions={deck?.deckCode ? <CabinetCopyDeckCode code={deck.deckCode} deckTitle={deckTitle(deck)} labelled /> : null} />
      {filters ? <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })} /> : null}
      <div className="player-cabinet-stack" aria-busy={answer.status === 'loading' || undefined}>
        {answer.status === 'error' ? <CabinetError message={answer.message} onRetry={answer.retry} /> : null}
        {answer.data && filters ? (deck
          ? <CabinetDeckBody answer={answer.data} deck={deck} format={format} deckId={deckId} filters={filters} history={history} />
          : filters.period === 'all'
            ? <CabinetEmpty title="Колода не найдена" text="В ваших играх нет этой колоды: возможно, ссылка устарела." />
            : <CabinetEmpty title="За выбранный период игр нет" resetHref={cabinetHref({ section: format, deckId })} />)
          : answer.status === 'error' ? null : <CabinetSkeleton />}
      </div>
    </>
  );
}
