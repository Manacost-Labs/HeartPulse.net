import { useMemo } from 'react';
import { CLASS_LABELS, classIconUrl, rankLabel } from '../model/format';
import { rankLine } from '../model/rankLine';
import type { ConstructedStats } from '../model/stats';
import { GameTimeline } from './GameTimeline';
import './PlayerStatsCharts.css';
import { useGameDateFormat } from '../hooks/gameStatsSource';

const RESULT_LABELS: Record<string, string> = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' };

/** «Платина 10» beside the axis. */
export const RANK_AXIS = 84;

/** The ladder rank of every ranked game in play order (`rankLine` decides the axis). */
export function RankTimeline({ points }: { points: ConstructedStats['rankSeries'] }) {
  const formatGameDate = useGameDateFormat();
  const line = useMemo(() => rankLine(points), [points]);
  return (
    <GameTimeline
      points={line.points}
      label={`Ранг по рейтинговым играм, всего ${line.points.length}`}
      leftAxis={RANK_AXIS}
      ticks={line.ticks}
      formatValue={line.formatValue}
      describe={point => `${formatGameDate(point.startedAt)}: ${RESULT_LABELS[point.result] ?? point.result}, ${rankLabel(point.rank)}`}
      renderCard={point => (
        <div className="player-stats-timeline__card-head">
          <img src={classIconUrl(point.playerClass)} alt="" />
          <div>
            <small>{formatGameDate(point.startedAt)}</small>
            <strong>{CLASS_LABELS[point.playerClass]}</strong>
          </div>
          <dl>
            <div><dt>Итог</dt><dd data-tone={point.result === 'win' ? 'better' : point.result === 'loss' ? 'worse' : undefined}>{RESULT_LABELS[point.result] ?? point.result}</dd></div>
            <div><dt>Ранг</dt><dd>{rankLabel(point.rank)}</dd></div>
          </dl>
        </div>
      )}
    />
  );
}
