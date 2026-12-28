import { useMemo, useState } from 'react';
import { pluralRu } from '../../../../shared/text/pluralRu';
import { ArrowRight } from 'lucide-react';
import { latestFilters } from '../../api/cabinetRequests';
import { useArenaStats, useGameHistory } from '../../hooks/cabinetData';
import { useCabinetFilters } from '../../hooks/useCabinetFilters';
import type { GameHistoryPage } from '../../model/cabinet';
import { arenaAverageWinsTrend, arenaRunIsGood } from '../../model/cabinetGames';
import { cabinetHref, type CabinetFilters as Filters } from '../../model/cabinetRoutes';
import { CLASS_LABELS, classIconUrl, formatDuration, formatNumber, formatPercent, formatPlayedDay, formatRecord, pluralGames, winrate } from '../../model/format';
import type { ArenaRun, ArenaStats } from '../../model/stats';
import { GameTimeline } from '../GameTimeline';
import { CabinetGameRow } from './CabinetGameRow';
import { CabinetCardRow, CabinetStage } from './CabinetStage';
import { useCabinet } from './CabinetContext';
import { CabinetEmpty, CabinetError, CabinetFilters, CabinetPageHeader, CabinetSection, CabinetKpis, CabinetSegmented, CabinetSkeleton, type CabinetKpi } from './CabinetParts';
import './CabinetGames.css';

const RUNS_SHOWN = 10;
const LATEST_SHOWN = 10;

const score = (run: Pick<ArenaRun, 'wins' | 'losses'>) => `${run.wins}–${run.losses}`;
const toneAgainst = (value: number | null, middle: number) => (value === null || value === middle ? undefined : value > middle ? 'better' as const : 'worse' as const);

function ArenaSummary({ stats }: { stats: ArenaStats }) {
  const { summary } = stats;
  const best = summary.bestRun;
  const playing = stats.runs.filter(run => !run.complete).length;
  const { regular, underground } = summary.byArena ?? {};
  const items: CabinetKpi[] = [
    { label: 'Забегов', value: formatNumber(summary.runs), caption: playing ? `${pluralRu(playing, 'идёт', 'идут', 'идут')} ${playing}` : undefined },
    { label: 'Среднее побед', value: formatNumber(summary.averageWins, 2), caption: regular?.runs && underground?.runs
      ? `Арена ${formatNumber(regular.averageWins, 1)}, Подпольная ${formatNumber(underground.averageWins, 1)}` : undefined },
    { label: 'Лучший забег', value: best ? score(best) : '—', caption: best ? CLASS_LABELS[best.playerClass] : undefined },
    { label: 'Полных забегов', value: formatNumber(summary.fullRuns ?? summary.twelveWinRuns), caption: '5 побед на Арене, 12 на Подпольной' },
    { label: 'Винрейт игр', value: formatPercent(summary.gameWinrate), tone: toneAgainst(summary.gameWinrate, 50),
      caption: formatRecord({ games: stats.games, wins: summary.wins, ties: stats.games - summary.wins - summary.losses }) },
    { label: 'В игре', value: formatDuration(summary.timePlayedSeconds) },
  ];
  return <CabinetKpis items={items} />;
}

function AverageWinsTrend({ runs, summary }: Pick<ArenaStats, 'runs' | 'summary'>) {
  const points = useMemo(() => arenaAverageWinsTrend(runs, summary), [runs, summary]);
  if (points.length < 2) return null;
  const format = (value: number) => formatNumber(value, 2);
  return (
    <figure className="player-cabinet-trend">
      <figcaption>Среднее побед после каждого забега</figcaption>
      <GameTimeline points={points} label={`Среднее побед после каждого из ${points.length} ${pluralRu(points.length, 'забега', 'забегов', 'забегов')}`}
        formatValue={format} pointName="забег"
        describe={point => `${formatPlayedDay(point.startedAt)}, ${CLASS_LABELS[point.run.playerClass]} ${score(point.run)}: в среднем ${format(point.value)}`}
        renderCard={point => (
          <div className="player-stats-timeline__card-head">
            <div><small>{formatPlayedDay(point.startedAt)}, {CLASS_LABELS[point.run.playerClass]} {score(point.run)}</small>
              <strong>{format(point.value)}</strong></div>
          </div>
        )} />
    </figure>
  );
}

function RunTags({ run }: { run: ArenaRun }) {
  if (!run.underground && run.complete) return null;
  return (
    <span className="player-cabinet-tags">
      {run.underground ? <span className="player-cabinet-tag">Подпольная</span> : null}
      {run.complete ? null : <span className="player-cabinet-tag">идёт</span>}
    </span>
  );
}

type RunOrder = 'recent' | 'best';
const RUN_ORDER: ReadonlyArray<{ value: RunOrder; label: string }> = [{ value: 'recent', label: 'Последние' }, { value: 'best', label: 'Лучшие' }];

function ArenaRuns({ runs, names }: { runs: readonly ArenaRun[]; names: Record<string, string> }) {
  const [order, setOrder] = useState<RunOrder>('recent');
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => [...runs].sort(order === 'best'
    ? (left, right) => right.wins - left.wins || left.losses - right.losses || right.lastPlayedAt - left.lastPlayedAt
    : (left, right) => right.lastPlayedAt - left.lastPlayedAt), [runs, order]);
  const shown = all ? sorted : sorted.slice(0, RUNS_SHOWN);
  return (
    <CabinetSection id="cabinet-arena-runs" title="Забеги"
      actions={<CabinetSegmented<RunOrder> label="Порядок забегов" value={order} options={RUN_ORDER} onChange={setOrder} />}>
      <ol className="player-cabinet-runs">
        {shown.map(run => (
          <li key={run.runId} className="player-cabinet-run">
            <img src={classIconUrl(run.playerClass)} alt="" width={32} height={32} loading="lazy" decoding="async" />
            <span className="player-cabinet-run__what">
              <strong>{CLASS_LABELS[run.playerClass]}</strong>
              <RunTags run={run} />
            </span>
            <CabinetCardRow cards={run.keyCards} names={names} />
            <span className="player-cabinet-run__score" data-tone={arenaRunIsGood(run) ? 'better' : undefined}
              aria-label={`${run.wins} ${pluralRu(run.wins, 'победа', 'победы', 'побед')}, ${run.losses} ${pluralRu(run.losses, 'поражение', 'поражения', 'поражений')}`}>{score(run)}</span>
            <small className="player-cabinet-run__games">{pluralGames(run.games)}</small>
            <time className="player-cabinet-run__date" dateTime={new Date(run.lastPlayedAt).toISOString()}>{formatPlayedDay(run.lastPlayedAt)}</time>
          </li>
        ))}
      </ol>
      {sorted.length > RUNS_SHOWN ? (
        <button type="button" className="player-cabinet-button player-cabinet-button--quiet" aria-expanded={all} onClick={() => setAll(value => !value)}>
          {all ? 'Свернуть' : `Показать все забеги (${formatNumber(sorted.length)})`}
        </button>
      ) : null}
    </CabinetSection>
  );
}

function ArenaClasses({ classes }: { classes: ArenaStats['classes'] }) {
  return (
    <CabinetSection id="cabinet-arena-classes" title="Классы">
      <div className="player-cabinet-table-wrap" role="region" aria-label="Классы на Арене" tabIndex={0}>
        <table className="player-cabinet-table">
          <thead>
            <tr><th scope="col">Класс</th><th scope="col">Забегов</th><th scope="col">Среднее побед</th><th scope="col">Игр</th>
              <th scope="col">Винрейт игр</th></tr>
          </thead>
          <tbody>
            {classes.map(row => {
              const rate = winrate(row);
              return (
                <tr key={row.playerClass}>
                  <th scope="row">
                    <span className="player-cabinet-class">
                      <img src={classIconUrl(row.playerClass)} alt="" width={24} height={24} loading="lazy" decoding="async" />
                      {CLASS_LABELS[row.playerClass]}
                    </span>
                  </th>
                  <td>{formatNumber(row.runs)}</td>
                  <td>{formatNumber(row.averageWins, 2)}</td>
                  <td>{formatNumber(row.games)}</td>
                  <td data-tone={toneAgainst(rate, 50)}>{formatPercent(rate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </CabinetSection>
  );
}

const ARENAS = [{ value: 'any', label: 'Обе Арены' }, { value: 'regular', label: 'Арена' }, { value: 'underground', label: 'Подпольная' }] as const;

/** One Arena or both; offered to a player who has played both, or who has already chosen one. */
function ArenaSwitch({ stats, value, onChange }: { stats: ArenaStats | null; value: boolean | null; onChange: (value: boolean | null) => void }) {
  const { regular, underground } = stats?.summary.byArena ?? {};
  if (value === null && !(regular?.runs && underground?.runs)) return null;
  return <CabinetSegmented label="Какая Арена" value={value === null ? 'any' : value ? 'underground' : 'regular'} options={ARENAS}
    onChange={next => onChange(next === 'any' ? null : next === 'underground')} />;
}

function BestRun({ stats }: { stats: ArenaStats }) {
  const best = stats.summary.bestRun;
  if (!best?.keyCards?.length) return null;
  return <CabinetStage id="cabinet-arena-best" title="Лучший забег" figure={score(best)} tone={arenaRunIsGood(best) ? 'better' : undefined}
    name={CLASS_LABELS[best.playerClass]} playerClass={best.playerClass} facts={[best.underground ? 'Подпольная арена' : 'Арена', formatPlayedDay(best.lastPlayedAt)]}
    visual={{ cards: best.keyCards, names: stats.cards ?? {} }} />;
}

/** The Арена page body for one answer: the best run, summary with the average-wins line, runs, classes and the latest games. */
export function CabinetArenaBody({ stats, latest, filters }: { stats: ArenaStats; latest: GameHistoryPage | null; filters: Filters }) {
  if (stats.games === 0 && stats.summary.runs === 0) {
    return <CabinetEmpty title="За выбранный период игр нет" resetHref={filters.period === 'all' && filters.underground === null ? undefined : cabinetHref({ section: 'arena' })} />;
  }
  return (
    <>
      <BestRun stats={stats} />
      <CabinetSection id="cabinet-arena-summary" title="Результаты" lead>
        <ArenaSummary stats={stats} />
        <AverageWinsTrend runs={stats.runs} summary={stats.summary} />
      </CabinetSection>
      {stats.runs.length ? <ArenaRuns runs={stats.runs} names={stats.cards ?? {}} /> : null}
      {stats.classes.length ? <ArenaClasses classes={stats.classes} /> : null}
      {latest?.games.length ? (
        <CabinetSection id="cabinet-arena-latest" title="Последние игры"
          actions={(
            <a className="player-cabinet-link" href={cabinetHref({ section: 'games' }, { mode: 'arena', period: filters.period, underground: filters.underground })}>
              Вся история<ArrowRight size={15} aria-hidden="true" />
            </a>
          )}>
          <ul className="player-cabinet-games">
            {latest.games.slice(0, LATEST_SHOWN).map(game => <CabinetGameRow key={game.id} game={game} names={latest.cards} art />)}
          </ul>
        </CabinetSection>
      ) : null}
    </>
  );
}

/** `/me/arena/` (docs/specs/player-stats-pages.md «Арена»): the mode answer and the newest games of its history. */
export function CabinetArenaPage() {
  const { modes } = useCabinet();
  const { filters, setFilters } = useCabinetFilters();
  const played = modes.arena > 0;
  const asked = played ? filters : null;
  const stats = useArenaStats(asked);
  const latest = useGameHistory(asked && latestFilters({ mode: 'arena', period: asked.period, underground: asked.underground }));
  return (
    <>
      <CabinetPageHeader title="Арена" />
      {!played ? <CabinetEmpty title="В этом режиме пока нет игр" text="Сыграйте забег на Арене с запущенным Hearthpulse — он появится здесь." /> : (
        <>
          {filters ? (
            <div className="player-cabinet-filters">
              <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })} />
              <ArenaSwitch stats={stats.data} value={filters.underground} onChange={underground => setFilters({ underground })} />
            </div>
          ) : null}
          <div className="player-cabinet-stack" aria-busy={stats.status === 'loading' || undefined}>
            {stats.status === 'error' ? <CabinetError message={stats.message} onRetry={stats.retry} /> : null}
            {stats.data && filters ? <CabinetArenaBody stats={stats.data} latest={latest.data} filters={filters} />
              : stats.status === 'error' ? null : <CabinetSkeleton />}
          </div>
        </>
      )}
    </>
  );
}
