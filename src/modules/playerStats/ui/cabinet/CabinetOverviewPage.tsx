import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStatsOverview } from '../../hooks/cabinetData';
import { useCabinetFilters } from '../../hooks/useCabinetFilters';
import { gamesAreStale } from '../../model/cabinetGames';
import type { OverviewBattlegrounds, OverviewConstructed, StatsOverview } from '../../model/cabinet';
import { cabinetHref, type CabinetFilters as Filters } from '../../model/cabinetRoutes';
import { deckTitle } from '../../model/deckNames';
import { MODE_LABELS, classIconUrl, formatGameDate, formatNumber, formatPercent, formatPlayedDay, formatRecord, formatSigned, pluralGames, rankLabel, winrate } from '../../model/format';
import { rankLine } from '../../model/rankLine';
import type { PlayerStatsMode } from '../../model/stats';
import { GameTimeline } from '../GameTimeline';
import { RANK_AXIS } from '../RankTimeline';
import { CabinetGameRow } from './CabinetGameRow';
import { useCabinet } from './CabinetContext';
import { CabinetCardRow, CabinetLastGame } from './CabinetStage';
import { CabinetEmpty, CabinetError, CabinetFilters, CabinetPageHeader, CabinetSection, CabinetSkeleton } from './CabinetParts';

/** The first number of a mode is the one the player looks for: it leads its plate. */
type Metric = { label: string; value: string; tone?: 'better' | 'worse'; change?: number | null };

const toneOf = (value: number | null) => (value === null || value === 0 ? undefined : value > 0 ? 'better' as const : 'worse' as const);

/** The app reads the rating and the rank after some games only; without either the plate leads with what is known. */
function battlegroundsMetrics(mode: OverviewBattlegrounds, duos: boolean): Metric[] {
  return [
    ...(mode.currentRating === null ? [] : [{ label: 'Рейтинг', value: formatNumber(mode.currentRating), change: mode.ratingChange }]),
    { label: 'Среднее место', value: formatNumber(mode.averagePlacement, 2) },
    { label: duos ? 'Топ-2' : 'Топ-4', value: formatPercent(mode.top4Rate) },
    { label: 'Игр', value: formatNumber(mode.games) },
  ];
}

function constructedMetrics(mode: OverviewConstructed): Metric[] {
  const ranked = mode.currentRank !== null;
  return [
    ...(ranked ? [{ label: 'Последний ранг', value: rankLabel(mode.currentRank) }] : []),
    { label: 'Винрейт', value: formatPercent(mode.winrate), tone: mode.winrate === null ? undefined : toneOf(mode.winrate - 50) },
    ranked ? { label: 'Лучший ранг', value: rankLabel(mode.bestRank) } : { label: 'Побед', value: formatNumber(mode.wins) },
    { label: 'Игр', value: formatNumber(mode.games) },
  ];
}

function arenaMetrics(arena: StatsOverview['arena']): Metric[] {
  const best = arena.bestRun;
  return [
    { label: 'Среднее побед', value: formatNumber(arena.averageWins, 2) },
    { label: 'Винрейт игр', value: formatPercent(arena.gameWinrate), tone: arena.gameWinrate === null ? undefined : toneOf(arena.gameWinrate - 50) },
    { label: 'Лучший забег', value: best ? `${best.wins}–${best.losses}` : '—' },
    { label: 'Забегов', value: formatNumber(arena.runs) },
  ];
}

function ModeCard({ mode, games, played, metrics, extra, address }: {
  /** Games of the period, or Arena runs known only by their record. */
  mode: PlayerStatsMode; games: number; played: number; metrics: Metric[]; extra?: string | null; address: Partial<Filters>;
}) {
  return (
    <li>
      <a className="player-cabinet-mode" data-mode={mode} href={cabinetHref({ section: mode }, address)}>
        <span className="player-cabinet-mode__head">
          <img src={`/patch-notes/mode-${mode}-96.webp`} alt="" width={40} height={40} decoding="async" />
          <strong>{MODE_LABELS[mode]}</strong>
          <ArrowRight size={18} aria-hidden="true" />
        </span>
        {games > 0 ? (
          <dl>
            {metrics.map(metric => (
              <div key={metric.label}><dt>{metric.label}</dt><dd data-tone={metric.tone}>{metric.value}{metric.change
                ? <small data-tone={toneOf(metric.change)}>{formatSigned(metric.change)}</small> : null}</dd></div>
            ))}
          </dl>
        ) : <span className="player-cabinet-muted">{played > 0 ? 'Нет игр за период' : 'Пока нет игр'}</span>}
        {extra ? <small className="player-cabinet-mode__extra">{extra}</small> : null}
      </a>
    </li>
  );
}

type TrendPoint = { startedAt: number; value: number; text: string };

function Trend({ title, points, format, ticks, leftAxis }: {
  title: string; points: TrendPoint[]; format: (value: number) => string; ticks?: (low: number, high: number) => number[]; leftAxis?: number;
}) {
  const timeline = useMemo(() => points.map((point, index) => ({ ...point, id: String(index) })), [points]);
  return (
    <figure className="player-cabinet-trend">
      <figcaption>{title}</figcaption>
      <GameTimeline points={timeline} label={`${title}: ${pluralGames(points.length)}`} formatValue={format} ticks={ticks} leftAxis={leftAxis}
        describe={point => `${formatGameDate(point.startedAt)}: ${point.text}`}
        renderCard={point => (
          <div className="player-stats-timeline__card-head">
            <div><small>{formatGameDate(point.startedAt)}</small><strong>{point.text}</strong></div>
          </div>
        )} />
    </figure>
  );
}

function RatingTrend({ title, series }: { title: string; series: OverviewBattlegrounds['series'] }) {
  const points = useMemo(() => series.map(({ startedAt, rating }) => ({ startedAt, value: rating, text: formatNumber(rating) })), [series]);
  return points.length > 1 ? <Trend title={title} points={points} format={value => formatNumber(Math.round(value))} /> : null;
}

function RankTrend({ title, series }: { title: string; series: OverviewConstructed['series'] }) {
  const line = useMemo(() => rankLine(series.map(point => ({ ...point, text: rankLabel(point.rank) }))), [series]);
  return line.points.length > 1
    ? <Trend title={title} points={line.points} format={line.formatValue} ticks={line.ticks} leftAxis={RANK_AXIS} /> : null;
}

/** The decks played last: each opens its page. */
function LatestDecks({ decks, names, period }: { decks: NonNullable<StatsOverview['latestDecks']>; names: Record<string, string>; period: Filters['period'] }) {
  return (
    <CabinetSection id="cabinet-latest-decks" title="Последние колоды">
      <ul className="player-cabinet-lastdecks">
        {decks.map(deck => {
          const rate = winrate(deck);
          return (
            <li key={`${deck.format}:${deck.key}`}>
              <a href={cabinetHref(deck.id ? { section: deck.format, deckId: deck.id } : { section: deck.format }, { period })}>
                <img src={classIconUrl(deck.playerClass)} alt="" width={44} height={44} loading="lazy" decoding="async" />
                <span className="player-cabinet-lastdecks__name"><strong>{deckTitle(deck)}</strong>
                  <small>{MODE_LABELS[deck.format]}, {formatPlayedDay(deck.lastPlayedAt)}</small></span>
                <span className="player-cabinet-lastdecks__rate"><strong data-tone={rate === null || deck.games < 5 ? undefined : toneOf(rate - 50)}>{formatPercent(rate)}</strong>
                  <small>{formatRecord(deck)}</small></span>
                <CabinetCardRow cards={deck.keyCards} names={names} />
              </a>
            </li>
          );
        })}
      </ul>
    </CabinetSection>
  );
}

export function CabinetOverviewBody({ overview, filters }: { overview: StatsOverview; filters: Filters }) {
  const { modes } = useCabinet();
  const { battlegrounds: solo, standard, wild } = overview;
  const hasTrend = [solo, overview.duos, standard, wild].some(mode => mode.series.length > 1);
  // Solo leads; an account that played only Duos in the period sees its Duos numbers instead.
  const soloShown = solo.games > 0 || overview.duos.games === 0;
  const period = { period: filters.period };
  const duos = !soloShown ? 'Только дуо' : overview.duos.games > 0
    ? `Дуо: ${pluralGames(overview.duos.games)}, среднее место ${formatNumber(overview.duos.averagePlacement, 2)}` : null;
  return (
    <>
      {gamesAreStale(overview.lastGameAt) && overview.lastGameAt ? (
        <p className="player-cabinet-fresh">Последняя игра пришла {formatPlayedDay(overview.lastGameAt).replace(/\.$/, '')}. Если вы играли
          позже, проверьте в приложении Hearthpulse, что вы вошли в этот аккаунт.</p>
      ) : null}
      {overview.latestGames[0] ? <CabinetLastGame game={overview.latestGames[0]} names={overview.cards} cardMeta={overview.cardMeta} /> : null}
      <CabinetSection id="cabinet-modes" title="Режимы" lead>
        <ul className="player-cabinet-modes">
          <ModeCard mode="battlegrounds" games={solo.games + overview.duos.games} played={modes.battlegrounds}
            metrics={battlegroundsMetrics(soloShown ? solo : overview.duos, !soloShown)} extra={duos}
            address={soloShown ? period : { ...period, duos: true }} />
          <ModeCard mode="standard" games={standard.games} played={modes.standard} metrics={constructedMetrics(standard)} address={period} />
          <ModeCard mode="wild" games={wild.games} played={modes.wild} metrics={constructedMetrics(wild)} address={period} />
          <ModeCard mode="arena" games={overview.arena.games || overview.arena.runs} played={modes.arena} metrics={arenaMetrics(overview.arena)} address={period} />
        </ul>
      </CabinetSection>
      {hasTrend ? (
        <CabinetSection id="cabinet-trends" title="Рейтинг и ранг"
          description="До 100 последних игр.">
          <div className="player-cabinet-trends">
            <RatingTrend title="Рейтинг Полей сражений" series={solo.series} />
            <RatingTrend title="Рейтинг в дуо" series={overview.duos.series} />
            <RankTrend title="Ранг в Стандарте" series={standard.series} />
            <RankTrend title="Ранг в Вольном" series={wild.series} />
          </div>
        </CabinetSection>
      ) : null}
      {overview.latestDecks?.length ? <LatestDecks decks={overview.latestDecks} names={overview.cards} period={filters.period} /> : null}
      <CabinetSection id="cabinet-latest" title="Последние игры"
        actions={<a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { period: filters.period })}>Вся история<ArrowRight size={15} aria-hidden="true" /></a>}>
        {overview.latestGames.length ? (
          <ul className="player-cabinet-games">
            {overview.latestGames.map(game => <CabinetGameRow key={game.id} game={game} names={overview.cards} cardMeta={overview.cardMeta} art />)}
          </ul>
        ) : <CabinetEmpty title="За выбранный период игр нет" resetHref={cabinetHref({ section: 'overview' })} />}
      </CabinetSection>
    </>
  );
}

/** `/me/`: every mode in short, the rating and rank trend and the latest games (docs/specs/player-stats-pages.md «Обзор»). */
export function CabinetOverviewPage() {
  const { filters, setFilters } = useCabinetFilters();
  const overview = useStatsOverview(filters);
  return (
    <>
      <CabinetPageHeader title="Моя статистика" />
      {filters ? <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })} /> : null}
      <div className="player-cabinet-stack" aria-busy={overview.status === 'loading' || undefined}>
        {overview.status === 'error' ? <CabinetError message={overview.message} onRetry={overview.retry} /> : null}
        {overview.data && filters ? <CabinetOverviewBody overview={overview.data} filters={filters} />
          : overview.status === 'error' ? null : <CabinetSkeleton />}
      </div>
    </>
  );
}
