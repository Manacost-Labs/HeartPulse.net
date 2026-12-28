import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import {
  CABINET_LOW_SAMPLE,
  DEFAULT_HERO_SORT,
  nextHeroSort,
  sortHeroes,
  type HeroSort,
  type HeroSortKey,
} from '../../model/cabinetBattlegrounds';
import { cabinetHref, type CabinetFilters } from '../../model/cabinetRoutes';
import { cardImageUrl, formatNumber, formatPercent, formatSigned } from '../../model/format';
import { HERO_MIN_GAMES, heroCombatRate, heroPickRate, heroTopHalfRate } from '../../model/heroTable';
import type { GlobalAvailability, HeroStats } from '../../model/stats';
import { VsGlobal } from '../VsGlobal';
import { CabinetSegmented } from './CabinetParts';
import './CabinetBattlegrounds.css';

export const signTone = (value: number | null) => (!value ? undefined : value > 0 ? 'better' as const : 'worse' as const);

/** Why the «в среднем по данным Hearthpulse» values are missing; nothing when they are shown or never exist. */
export function CabinetGlobalNote({ availability }: { availability: GlobalAvailability }) {
  if (availability === 'available' || availability === 'none') return null;
  return (
    <p className="player-cabinet-note">
      {availability === 'subscription'
        ? <>Сравнение со всеми игроками открывает <a href="/?login#account-access">подписка на разделы Полей сражений</a>.</>
        : 'Общая статистика сейчас недоступна, поэтому сравнения скрыты.'}
    </p>
  );
}

const MAX_TURNS = 15;

/**
 * Combat win rate per tavern turn as columns on one 0–100% scale: the dashed
 * rule is 50%, a gold tick the global value of that turn. A turn with fewer
 * than three combats is muted; it is a guess, not a trend.
 */
export function CabinetCombatTurns({ own, global, label }: {
  own: ReadonlyArray<{ turn: number; winrate: number; rounds: number }>;
  global: ReadonlyArray<{ turn: number; winrate: number }> | null;
  label: string;
}) {
  const turns = own.filter(point => point.turn >= 1 && point.turn <= MAX_TURNS);
  const globalByTurn = new Map(global?.map(point => [point.turn, point.winrate]) ?? []);
  const describe = turns.map(point => `ход ${point.turn}: ${formatPercent(point.winrate)} из ${point.rounds}`
    + (globalByTurn.has(point.turn) ? `, в среднем ${formatPercent(globalByTurn.get(point.turn) ?? null)}` : '')).join('; ');
  return (
    <div className="player-cabinet-turns" role="img" aria-label={`${label}: ${describe}`}>
      <ol className="player-cabinet-turns__columns" style={{ gridTemplateColumns: `repeat(${turns.length}, minmax(0, 1fr))` }}>
        {turns.map(point => {
          const average = globalByTurn.get(point.turn);
          return (
            <li key={point.turn} data-low={point.rounds < CABINET_LOW_SAMPLE || undefined}
              title={`Ход ${point.turn}: ${formatPercent(point.winrate)}, боёв ${point.rounds}`}>
              <span className="player-cabinet-turns__value" data-tone={point.winrate >= 50 ? 'better' : 'worse'}>
                {formatNumber(point.winrate, 0)}
              </span>
              <span className="player-cabinet-turns__track">
                <span className="player-cabinet-turns__bar" data-tone={point.winrate >= 50 ? 'better' : 'worse'}
                  style={{ blockSize: `${Math.max(2, point.winrate)}%` }} />
                {average !== undefined ? <span className="player-cabinet-turns__global" style={{ insetBlockEnd: `${average}%` }} /> : null}
              </span>
              <span className="player-cabinet-turns__turn">{point.turn}</span>
            </li>
          );
        })}
      </ol>
      <div className="player-cabinet-legend">
        <span>Ход таверны, % побед в бою</span>
        {globalByTurn.size ? <span><i className="player-cabinet-legend__global" aria-hidden="true" />в среднем по данным Hearthpulse</span> : null}
      </div>
    </div>
  );
}

/** `wide`: a phone leaves the column to the hero's page. */
type Column = { key: HeroSortKey; label: string; wide?: boolean };

function SortHeader({ column, sort, onSort }: { column: Column; sort: HeroSort; onSort: (key: HeroSortKey) => void }) {
  const active = sort.key === column.key;
  const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" data-wide={column.wide || undefined} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(column.key)}>{column.label}<Icon size={13} aria-hidden="true" /></button>
    </th>
  );
}

const MIN_GAMES = HERO_MIN_GAMES.map(games => ({ value: String(games), label: games === 1 ? 'Все герои' : `От ${games} игр` }));

/**
 * Every hero of the answer in a table the player sorts by any number; the
 * whole row opens the hero's page with the same filters (combats by turn live
 * there). Heroes with fewer than three games stay in the list, muted.
 */
export function CabinetHeroTable({ heroes, names, duos, withGlobal, filters }: {
  heroes: readonly HeroStats[];
  names: Record<string, string>;
  duos: boolean;
  withGlobal: boolean;
  filters: Pick<CabinetFilters, 'period' | 'duos' | 'mmr'>;
}) {
  const [sort, setSort] = useState<HeroSort>(DEFAULT_HERO_SORT);
  const [minGames, setMinGames] = useState('1');
  const rows = useMemo(() => sortHeroes(heroes.filter(hero => hero.games >= Number(minGames)), sort), [heroes, sort, minGames]);
  const mostPlayed = Math.max(0, ...heroes.map(hero => hero.games));
  // Only the limits some hero reaches, so a choice never empties the table.
  const limits = MIN_GAMES.filter(({ value }) => Number(value) <= mostPlayed);
  const fought = heroes.some(hero => hero.combat.length > 0);
  // Not every game comes with a rating; a column of dashes tells nothing, and a phone shows the top-4 share instead.
  const rated = heroes.some(hero => hero.netRating !== null);
  const columns: Column[] = [
    { key: 'games', label: 'Игр' },
    { key: 'averagePlacement', label: 'Среднее место' },
    { key: 'top4', label: duos ? 'Топ-2' : 'Топ-4', wide: rated },
    ...(rated ? [{ key: 'netRating' as const, label: 'Рейтинг' }] : []),
    ...(fought ? [{ key: 'combat' as const, label: 'Победы в боях', wide: true }] : []),
    { key: 'pickRate', label: 'Выбор', wide: true },
  ];
  const onSort = (key: HeroSortKey) => setSort(current => nextHeroSort(current, key));
  const hrefFilters = { period: filters.period, duos: filters.duos, mmr: filters.mmr };
  return (
    <>
      {limits.length > 1 ? <CabinetSegmented label="Минимум игр на герое" value={minGames} options={limits} onChange={setMinGames} /> : null}
      <div className="player-cabinet-table" role="region" aria-label="Таблица героев" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Герой</th>
              {columns.map(column => <SortHeader key={column.key} column={column} sort={sort} onSort={onSort} />)}
            </tr>
          </thead>
          <tbody>
            {rows.map(hero => {
              const name = names[hero.heroCardId] ?? hero.heroCardId;
              const pick = heroPickRate(hero);
              return (
                <tr key={hero.heroCardId} data-low={hero.games < CABINET_LOW_SAMPLE || undefined}>
                  <th scope="row">
                    <a href={cabinetHref({ section: 'battlegrounds', heroCardId: hero.heroCardId }, hrefFilters)}>
                      <img src={cardImageUrl(hero.heroCardId)} alt="" width={40} height={40} loading="lazy" decoding="async" />
                      <span>{name}</span>
                    </a>
                  </th>
                  <td>{formatNumber(hero.games)}</td>
                  <td>
                    {formatNumber(hero.averagePlacement, 2)}
                    {withGlobal ? <VsGlobal own={hero.averagePlacement} global={hero.global?.averagePlacement ?? null} digits={2} lowerIsBetter /> : null}
                  </td>
                  <td data-wide={rated || undefined}>{formatPercent(heroTopHalfRate(hero))}</td>
                  {rated ? <td data-tone={signTone(hero.netRating)}>{formatSigned(hero.netRating)}</td> : null}
                  {fought ? <td data-wide>{formatPercent(heroCombatRate(hero))}</td> : null}
                  <td data-wide>
                    {pick === null ? '—' : formatPercent(pick)}
                    {withGlobal ? <VsGlobal own={pick} global={hero.global?.pickRatePercent ?? null} unit="%" /> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
