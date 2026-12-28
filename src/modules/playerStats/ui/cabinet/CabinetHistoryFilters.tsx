import { useEffect, useRef, useState } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { historyMode, historyModePatch } from '../../model/cabinetGames';
import { MAX_SEARCH_LENGTH, type CabinetFilters as Filters } from '../../model/cabinetRoutes';
import { CLASS_LABELS, MODE_LABELS } from '../../model/format';
import type { HearthstoneClass, PlayerStatsMode } from '../../model/stats';
import { CabinetFilters, CabinetSegmented } from './CabinetParts';
import './CabinetGames.css';

const MODE_OPTIONS: ReadonlyArray<{ value: PlayerStatsMode | 'all'; label: string }> = [
  { value: 'all', label: 'Все режимы' },
  ...(['battlegrounds', 'standard', 'wild', 'arena'] as const).map(mode => ({ value: mode, label: MODE_LABELS[mode] })),
];
const DUOS_OPTIONS = [{ value: 'any', label: 'Соло и дуо' }, { value: 'solo', label: 'Соло' }, { value: 'duos', label: 'Дуо' }] as const;
const CLASSES = Object.entries(CLASS_LABELS) as Array<[HearthstoneClass, string]>;

const ARENA_OPTIONS = [{ value: 'any', label: 'Обе Арены' }, { value: 'regular', label: 'Арена' }, { value: 'underground', label: 'Подпольная' }] as const;
const RESULT_OPTIONS = [{ value: 'any', label: 'Все игры' }, { value: 'win', label: 'Победы' }, { value: 'loss', label: 'Поражения' }] as const;
const SEARCH_DELAY_MS = 350;

type Patch = (patch: Partial<Filters>) => void;

function ClassSelect({ label, value, onChange }: { label: string; value: HearthstoneClass | null; onChange: (value: HearthstoneClass | null) => void }) {
  return (
    <label className="player-cabinet-select">
      <span>{label}</span>
      <select value={value ?? ''} onChange={event => onChange((event.target.value || null) as HearthstoneClass | null)}>
        <option value="">Любой</option>
        {CLASSES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" className="player-cabinet-chip" onClick={onRemove} aria-label={`Убрать фильтр «${label}»`}>
      {label}<X size={14} aria-hidden="true" />
    </button>
  );
}

/** The search writes to the address once the player stops typing; «Сбросить фильтры» and Back empty the field too. */
function Search({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const [typed, setTyped] = useState({ text: value ?? '', from: value });
  const timer = useRef(0);
  if (typed.from !== value) setTyped({ text: (typed.text.trim() || null) === value ? typed.text : value ?? '', from: value });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const search = (text: string) => {
    setTyped(current => ({ ...current, text }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onChange(text.trim() || null), SEARCH_DELAY_MS);
  };
  return (
    <label className="player-cabinet-search">
      <SearchIcon size={16} aria-hidden="true" />
      <span className="player-cabinet-sr">Поиск по истории</span>
      <input type="search" value={typed.text} maxLength={MAX_SEARCH_LENGTH} placeholder="Герой, колода или класс" onChange={event => search(event.target.value)} />
    </label>
  );
}

/**
 * Every filter of `GET /api/account/games`. Mode, Duos, the Arena, the
 * classes, the result and the search are controls; a hero or a deck arrives
 * from their pages and the game page (`?hero=`, `?deck=`) and shows as a
 * removable chip, since the history has no list of them of its own.
 */
export function CabinetHistoryFilters({ filters, names, setFilters }: {
  filters: Filters; names: { hero: string | null; deck: string | null }; setFilters: Patch;
}) {
  const mode = historyMode(filters);
  return (
    <div className="player-cabinet-filters">
      <CabinetFilters period={filters.period} onPeriod={period => setFilters({ period })} />
      <CabinetSegmented label="Режим" value={mode ?? 'all'} options={MODE_OPTIONS}
        onChange={value => setFilters(historyModePatch(filters, value === 'all' ? null : value))} />
      {mode === 'battlegrounds' ? (
        <CabinetSegmented label="Соло или дуо" value={filters.duos === null ? 'any' : filters.duos ? 'duos' : 'solo'} options={DUOS_OPTIONS}
          onChange={value => setFilters({ mode: 'battlegrounds', duos: value === 'any' ? null : value === 'duos' })} />
      ) : null}
      {mode === 'arena' ? (
        <CabinetSegmented label="Какая Арена" value={filters.underground === null ? 'any' : filters.underground ? 'underground' : 'regular'}
          options={ARENA_OPTIONS} onChange={value => setFilters({ mode: 'arena', underground: value === 'any' ? null : value === 'underground' })} />
      ) : null}
      <CabinetSegmented label="Результат" value={filters.result ?? 'any'} options={RESULT_OPTIONS}
        onChange={value => setFilters({ result: value === 'any' ? null : value })} />
      <Search value={filters.search} onChange={search => setFilters({ search })} />
      {mode === 'battlegrounds' ? null : (
        <div className="player-cabinet-selects">
          <ClassSelect label="Мой класс" value={filters.playerClass} onChange={playerClass => setFilters({ playerClass })} />
          <ClassSelect label="Класс соперника" value={filters.opponentClass} onChange={opponentClass => setFilters({ opponentClass })} />
        </div>
      )}
      {filters.heroCardId ? <Chip label={`Герой: ${names.hero ?? filters.heroCardId}`} onRemove={() => setFilters({ heroCardId: null })} /> : null}
      {filters.deckId ? <Chip label={`Колода: ${names.deck ?? 'выбранная'}`} onRemove={() => setFilters({ deckId: null })} /> : null}
    </div>
  );
}
