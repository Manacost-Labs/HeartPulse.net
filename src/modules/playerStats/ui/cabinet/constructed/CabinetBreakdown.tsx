import { useMemo, useState } from 'react';
import { cabinetHref } from '../../../model/cabinetRoutes';
import { sortWinrateRows, winrateBreakdowns, type BreakdownKey, type WinrateRow } from '../../../model/constructedCabinet';
import type { ConstructedStats, StatsPeriod } from '../../../model/stats';
import { CabinetSection, CabinetSegmented } from '../CabinetParts';
import { CabinetWinrateRows } from './CabinetWinrateRows';

type Order = 'games' | 'rate';
const ORDERS = [{ value: 'games', label: 'По играм' }, { value: 'rate', label: 'По винрейту' }] as const;

/** «Подробнее»: the win rate by own and opponent classes and archetypes and by the length of a game, one split at a time. */
export function CabinetBreakdown({ stats, period }: { stats: ConstructedStats; period: StatsPeriod }) {
  const breakdowns = useMemo(() => winrateBreakdowns(stats), [stats]);
  const [chosen, setChosen] = useState<BreakdownKey>('opponentClasses');
  const [order, setOrder] = useState<Order>('games');
  const shown = breakdowns.find(item => item.value === chosen) ?? breakdowns[0];
  // The lengths stand in their own order: from the quickest games to the longest.
  const rows = useMemo(() => (!shown || shown.value === 'lengths' ? shown?.rows ?? [] : sortWinrateRows(shown.rows, order)), [shown, order]);
  if (!shown) return null;
  const games = (row: WinrateRow) => cabinetHref({ section: 'games' }, { mode: stats.mode, period,
    ...(shown.value === 'classes' ? { playerClass: row.playerClass } : { opponentClass: row.playerClass }) });
  return (
    <CabinetSection id="cabinet-constructed-breakdown" title="Подробнее" description="Без цвета — меньше 5 игр."
      actions={shown.value === 'lengths' ? null
        : <CabinetSegmented<Order> label="Порядок строк" value={order} options={ORDERS} onChange={setOrder} />}>
      <CabinetSegmented<BreakdownKey> label="Разбивка винрейта" value={shown.value} options={breakdowns} onChange={setChosen} />
      <CabinetWinrateRows rows={rows} label={shown.label} showClass={shown.value === 'archetypes' || shown.value === 'opponentArchetypes'}
        href={shown.value === 'classes' || shown.value === 'opponentClasses' ? games : undefined} />
    </CabinetSection>
  );
}
