import type { CatalogCardMedia } from '../constructedCards/public.js';
import type { StandardMetaClassKey } from './catalogContracts.js';

export type ConstructedArchetypeHistoryPoint = {
  recordedAt: string;
  games: number;
  winrate: number | null;
  popularity: number | null;
  turns: number | null;
  durationMinutes: number | null;
  climbingSpeed: number | null;
  /** HSGuru period of the slice (`black_empire`, `patch_36.6.3`); games accumulate within it. */
  patch?: string | null;
};

export type ConstructedArchetypeClassMatchup = {
  classKey: StandardMetaClassKey;
  classLabel: string;
  winrate: number;
  games: number;
  share: number | null;
};

export type ConstructedArchetypeCardStat = {
  cardId: string | null;
  dbfId: number | null;
  cardName: string;
  cost: number | null;
  mulliganImpact: number | null;
  mulliganCount: number;
  drawnImpact: number | null;
  drawnCount: number | null;
  keptImpact: number | null;
  keptCount: number | null;
} & CatalogCardMedia;

export type ConstructedArchetypeAnalysis = {
  rank: 'legend';
  period: 'past_week';
  state: 'ok' | 'partial' | 'error';
  updatedAt: string | null;
  matchupsUpdatedAt: string | null;
  cardStatsUpdatedAt: string | null;
  sourceUrls: {
    matchups: string;
    cards: string;
  };
  classMatchups: ConstructedArchetypeClassMatchup[];
  cardStats: ConstructedArchetypeCardStat[];
};
