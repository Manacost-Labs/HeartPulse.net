import type { CabinetPage } from '@/src/modules/playerStats/public';

const SECTIONS: Record<CabinetPage['section'], string> = {
  overview: 'Обзор', battlegrounds: 'Поля сражений', standard: 'Стандарт', wild: 'Вольный', arena: 'Арена', games: 'История игр',
};

/** The document title of a `/me/` page: the route's metadata and a move inside the section name it alike. */
export function playerCabinetTitle(page: CabinetPage): string {
  const name = 'gameId' in page ? 'Игра' : 'heroCardId' in page ? `Герой — ${SECTIONS.battlegrounds}`
    : 'deckId' in page ? `Колода — ${SECTIONS[page.section]}` : SECTIONS[page.section];
  return `${name} — Моя статистика — HearthPulse`;
}
