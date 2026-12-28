import { useMemo, useState } from 'react';
import { SegmentedControl } from '../../vendor/varylo-ui/navigation/SegmentedControl';
import {
  CLASS_LABELS,
  arenaRunIsGood,
  arenaRunsInOrder,
  classIconUrl,
  formatNumber,
  formatPercent,
  useGameDateFormat,
  winrate,
  winrateTone,
  type ArenaRunOrder,
  type ArenaStats,
  type ProfileStatsText,
} from '../../modules/playerStats/public';
import { RecentArenaGames } from './RecentGamesBlock';
import { StatsBlock } from './StatsBlock';

type Run = ArenaStats['runs'][number];
const RUNS_SHOWN = 10;

function ClassName({ playerClass, note }: { playerClass: Run['playerClass']; note?: string }) {
  return (
    <span className="profile-class">
      <img src={classIconUrl(playerClass)} alt="" width="36" height="36" loading="lazy" decoding="async" />
      <span><strong>{CLASS_LABELS[playerClass]}</strong>{note ? <small>{note}</small> : null}</span>
    </span>
  );
}

function RunRow({ run, text }: { run: Run; text: ProfileStatsText }) {
  const formatGameDate = useGameDateFormat();
  const note = [run.underground ? text.underground : null, run.complete ? null : text.runGoesOn].filter(Boolean).join(', ');
  return (
    <li className="profile-run">
      <ClassName playerClass={run.playerClass} note={note} />
      <strong className="profile-run__score" data-tone={arenaRunIsGood(run) ? 1 : undefined}>{run.wins}–{run.losses}</strong>
      <time dateTime={new Date(run.lastPlayedAt).toISOString()}>{formatGameDate(run.lastPlayedAt)}</time>
    </li>
  );
}

function ClassTable({ classes, text }: { classes: ArenaStats['classes']; text: ProfileStatsText }) {
  return (
    <table className="profile-classes" aria-label={text.classes}>
      <thead>
        <tr><th scope="col">{text.playerClass}</th><th scope="col">{text.runsColumn}</th><th scope="col">{text.averageWins}</th><th scope="col">{text.gameWinrate}</th></tr>
      </thead>
      <tbody>
        {classes.map(row => {
          const rate = winrate(row);
          return (
            <tr key={row.playerClass}>
              <th scope="row"><ClassName playerClass={row.playerClass} /></th>
              <td>{formatNumber(row.runs)}</td>
              <td>{formatNumber(row.averageWins, 2)}</td>
              <td data-tone={Math.sign(winrateTone(rate)) || undefined}>{formatPercent(rate)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Arena under the header numbers: runs with their score (latest or best first) and classes. */
export function ArenaStatsView({ stats, text }: { stats: ArenaStats; text: ProfileStatsText }) {
  const [order, setOrder] = useState<ArenaRunOrder>('recent');
  const [all, setAll] = useState(false);
  const runs = useMemo(() => arenaRunsInOrder(stats.runs, order), [stats.runs, order]);
  return (
    <>
      <div className="player-stats-pair">
        <StatsBlock title={text.runsTitle} aside={(
          <SegmentedControl aria-label={text.runOrder} size="sm" value={order} onValueChange={value => setOrder(value as ArenaRunOrder)}
            options={[{ value: 'recent', label: text.runsRecent }, { value: 'best', label: text.runsBest }]} />
        )}>
          <ol className="profile-runs">
            {(all ? runs : runs.slice(0, RUNS_SHOWN)).map(run => <RunRow key={run.runId} run={run} text={text} />)}
          </ol>
          {runs.length > RUNS_SHOWN ? (
            <button type="button" className="profile-games__more" aria-expanded={all} onClick={() => setAll(value => !value)}>
              {all ? text.showLess : text.showAllRuns(runs.length)}
            </button>
          ) : null}
        </StatsBlock>
        <StatsBlock title={text.classes}><ClassTable classes={stats.classes} text={text} /></StatsBlock>
      </div>
      <RecentArenaGames games={stats.recentGames} text={text} />
    </>
  );
}
