/**
 * The pages of the `/me/` section and their addresses. Kept apart from the filters (`cabinetRoutes.ts`) because
 * the bar of the player's pages, and so every public page, loads this file.
 */
export type CabinetSection = 'overview' | 'battlegrounds' | 'standard' | 'wild' | 'arena' | 'games';

/** One address of the section; sub-pages name their parent's section. */
export type CabinetPage =
  | { section: 'overview' }
  | { section: 'battlegrounds' }
  | { section: 'battlegrounds'; heroCardId: string }
  | { section: 'standard' | 'wild' }
  | { section: 'standard' | 'wild'; deckId: string }
  | { section: 'arena' }
  | { section: 'games' }
  | { section: 'games'; gameId: string };

export const CABINET_NAV: ReadonlyArray<{ section: CabinetSection; label: string }> = [
  { section: 'overview', label: 'Обзор' },
  { section: 'battlegrounds', label: 'Поля сражений' },
  { section: 'standard', label: 'Стандарт' },
  { section: 'wild', label: 'Вольный' },
  { section: 'arena', label: 'Арена' },
  { section: 'games', label: 'История игр' },
];

export function cabinetPath(page: CabinetPage | { section: CabinetSection }): string {
  switch (page.section) {
    case 'overview': return '/me/';
    case 'battlegrounds': return 'heroCardId' in page ? `/me/battlegrounds/heroes/${encodeURIComponent(page.heroCardId)}/` : '/me/battlegrounds/';
    case 'standard':
    case 'wild': return 'deckId' in page ? `/me/${page.section}/decks/${encodeURIComponent(page.deckId)}/` : `/me/${page.section}/`;
    case 'arena': return '/me/arena/';
    default: return 'gameId' in page ? `/me/games/${encodeURIComponent(page.gameId)}/` : '/me/games/';
  }
}

/** The section an address belongs to (sub-pages included), or null outside `/me/`. */
export function cabinetSectionOfPath(pathname: string): CabinetSection | null {
  const match = /^\/me(?:\/([a-z]+))?(?:\/|$)/.exec(pathname);
  if (!match) return null;
  if (!match[1]) return 'overview';
  return CABINET_NAV.find(item => item.section !== 'overview' && item.section === match[1])?.section ?? null;
}

/** The query that carries the period of an address to another section; small, for the bar every page loads. */
export const periodQuery = (search: string | null): string => {
  const period = /[?&](period=(?:7|30|90|season))(?:&|$)/.exec(search ?? '');
  return period ? `?${period[1]}` : '';
};
