'use client';

import { MatchupHeatmap } from '@/src/features/playerStats/MatchupHeatmap';
import '@/src/features/playerStats/ProfileStats.css';
import {
  CabinetArenaPage,
  CabinetBattlegroundsPage,
  CabinetConstructedPage,
  CabinetDeckPage,
  CabinetGamePage,
  CabinetHeroPage,
  CabinetHistoryPage,
  CabinetOverviewPage,
  PROFILE_STATS_TEXT,
  type CabinetPage,
  type ConstructedStats,
} from '@/src/modules/playerStats/public';

// The account statistics' heat grid (own class × opponent class), reused as is.
const matchupGrid = (stats: ConstructedStats) => <MatchupHeatmap stats={stats} text={PROFILE_STATS_TEXT.ru} />;

/** The body of one `/me/` address; the section's layout renders it, so a switch needs no server round trip. */
export function PlayerCabinetBody({ page }: { page: CabinetPage }) {
  switch (page.section) {
    case 'overview': return <CabinetOverviewPage />;
    case 'arena': return <CabinetArenaPage />;
    case 'games': return 'gameId' in page ? <CabinetGamePage gameId={page.gameId} /> : <CabinetHistoryPage />;
    case 'battlegrounds': return 'heroCardId' in page ? <CabinetHeroPage heroCardId={page.heroCardId} /> : <CabinetBattlegroundsPage />;
    default: return 'deckId' in page ? <CabinetDeckPage format={page.section} deckId={page.deckId} />
      : <CabinetConstructedPage format={page.section} matchupGrid={matchupGrid} />;
  }
}
