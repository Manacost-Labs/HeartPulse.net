import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, RotateCw } from 'lucide-react';
import { LoadingBlock } from '../../../../shared/ui/LoadingSurface';
import { PERIOD_OPTIONS } from '../../model/format';
import type { GlobalMmrFilter, StatsPeriod } from '../../model/stats';

/** The page's only `h1` block. `back` is the list a detail page belongs to. */
export function CabinetPageHeader({ back, title, description, actions }: {
  back?: { href: string; label: string }; title: string; description?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="player-cabinet-page-head">
      <div>
        {back ? <a className="player-cabinet-back" href={back.href}><ArrowLeft size={17} aria-hidden="true" />{back.label}</a> : null}
        <h1>{title}</h1>
        {description ? <p className="player-cabinet-muted">{description}</p> : null}
      </div>
      {actions ? <div className="player-cabinet-page-head__actions">{actions}</div> : null}
    </header>
  );
}

/** One section of a page. `lead` is the block right under the page's title: its own title is for screen readers only. */
export function CabinetSection({ id, title, description, actions, lead = false, children }: {
  id: string; title: string; description?: ReactNode; actions?: ReactNode; lead?: boolean; children: ReactNode;
}) {
  return (
    <section className="player-cabinet-section" aria-labelledby={`${id}-title`} id={id}>
      <header className={lead ? 'player-cabinet-sr' : 'player-cabinet-section__head'}>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          {description ? <p className="player-cabinet-muted">{description}</p> : null}
        </div>
        {actions ? <div className="player-cabinet-section__actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

export type CabinetKpi = { label: string; value: ReactNode; tone?: 'better' | 'worse'; caption?: string; compare?: ReactNode };

/** The page's key numbers on one plate; a number shown here is not repeated below. */
export function CabinetKpis({ items, label }: { items: readonly CabinetKpi[]; label?: string }) {
  return (
    <dl className="player-cabinet-kpis" aria-label={label}>
      {items.map(item => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd data-tone={item.tone}>{item.value}</dd>
          {item.caption ? <dd className="player-cabinet-kpis__caption">{item.caption}</dd> : null}
          {item.compare ? <dd className="player-cabinet-kpis__caption">{item.compare}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** A row of pressed/unpressed buttons: the filters' look, for every switch of the section's pages. */
export function CabinetSegmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void;
}) {
  return (
    <div className="player-cabinet-segmented" role="group" aria-label={label}>
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

const DUOS_OPTIONS = [{ value: 'solo', label: 'Соло' }, { value: 'duos', label: 'Дуо' }] as const;
const MMR_OPTIONS: ReadonlyArray<{ value: GlobalMmrFilter; label: string }> = [
  { value: 'TOP_50_PERCENT', label: 'Топ 50%' },
  { value: 'TOP_20_PERCENT', label: 'Топ 20%' },
  { value: 'TOP_5_PERCENT', label: 'Топ 5%' },
  { value: 'TOP_1_PERCENT', label: 'Топ 1%' },
];

/**
 * The shared filter row: the period always, Solo/Duos and the global bracket
 * only when the page passes their handlers. Values come from the address
 * (`useCabinetFilters`), so the row is controlled.
 */
export function CabinetFilters({ period, onPeriod, duos, onDuos, mmr, onMmr }: {
  period: StatsPeriod; onPeriod: (value: StatsPeriod) => void;
  duos?: boolean; onDuos?: (value: boolean) => void;
  mmr?: GlobalMmrFilter; onMmr?: (value: GlobalMmrFilter) => void;
}) {
  return (
    <div className="player-cabinet-filters">
      <CabinetSegmented label="Период" value={period} options={PERIOD_OPTIONS} onChange={onPeriod} />
      {onDuos ? <CabinetSegmented label="Режим Полей сражений" value={duos ? 'duos' : 'solo'} options={DUOS_OPTIONS}
        onChange={value => onDuos(value === 'duos')} /> : null}
      {onMmr && mmr ? <CabinetSegmented label="Сравнение с игроками" value={mmr} options={MMR_OPTIONS} onChange={onMmr} /> : null}
    </div>
  );
}

/** No data for the filters: what happened and the way back to the full view. */
export function CabinetEmpty({ title, text, resetHref }: { title: string; text?: ReactNode; resetHref?: string }) {
  return (
    <div className="player-cabinet-empty">
      <p><strong>{title}</strong></p>
      {text ? <p className="player-cabinet-muted">{text}</p> : null}
      {resetHref ? <a className="player-cabinet-link" href={resetHref}>Сбросить фильтры<ArrowRight size={15} aria-hidden="true" /></a> : null}
    </div>
  );
}

export function CabinetError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="player-cabinet-error" role="alert">
      <p>{message}</p>
      <button type="button" className="player-cabinet-button player-cabinet-button--quiet" onClick={onRetry}>
        <RotateCw size={15} aria-hidden="true" />Повторить
      </button>
    </div>
  );
}

/** A page another release fills: says so and offers the pages that already exist. */
export function CabinetPlaceholder({ title, links }: { title: string; links: ReadonlyArray<{ href: string; label: string }> }) {
  return (
    <>
      <CabinetPageHeader title={title} />
      <div className="player-cabinet-empty">
        <p><strong>Страница скоро появится</strong></p>
        <p className="player-cabinet-muted">Мы собираем для неё отдельный экран. Пока загляните сюда:</p>
        <ul className="player-cabinet-links">
          {links.map(link => <li key={link.href}><a className="player-cabinet-link" href={link.href}>{link.label}<ArrowRight size={15} aria-hidden="true" /></a></li>)}
        </ul>
      </div>
    </>
  );
}

/** A loading body of a page: keeps the place without inventing content. */
export function CabinetSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="player-cabinet-skeleton" aria-hidden="true">
      {Array.from({ length: blocks }, (_, index) => <LoadingBlock key={index} className="player-cabinet-skeleton__block" />)}
    </div>
  );
}
