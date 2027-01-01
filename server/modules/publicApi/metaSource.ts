import type {
  ConstructedArchetypeAnalysis,
  ConstructedArchetypeCatalog,
  ConstructedArchetypeFormat,
  ConstructedArchetypeHistoryPoint,
} from '../constructedArchetypes/public.js';

export type PublicMetaStatisticsFormat = 'standard' | 'wild';
export type PublicMetaStatisticsRank =
  | 'all'
  | 'diamond'
  | 'diamond_4_1'
  | 'diamond_to_legend'
  | 'legend'
  | 'top_5000'
  | 'top_1000'
  | 'top_500'
  | 'top_100';
export type PublicMetaStatisticsPeriod = '1d' | '3d' | '7d' | '14d' | 'patch';

export const MIN_GAMES = [100, 250, 500, 1000, 2500, 5000] as const;
export const RANK_MAP = {
  all: 'all',
  diamond: 'diamond_all',
  diamond_4_1: 'diamond',
  diamond_to_legend: 'diamond_legend',
  legend: 'legend',
  top_5000: 'top_5k',
  top_1000: 'top_legend',
  top_500: 'top_500',
  top_100: 'top_100',
} as const satisfies Record<PublicMetaStatisticsRank, string>;
export const PERIOD_MAP = {
  '1d': 'past_day',
  '3d': 'past_3_days',
  '7d': 'past_week',
  '14d': 'past_2_weeks',
} as const satisfies Record<Exclude<PublicMetaStatisticsPeriod, 'patch'>, string>;

type SourceRank = (typeof RANK_MAP)[keyof typeof RANK_MAP];
export type SourcePeriod = (typeof PERIOD_MAP)[keyof typeof PERIOD_MAP] | `patch_${string}`;
type MinimumGames = (typeof MIN_GAMES)[number];

type ValidatedMetaSlice = {
  datasetVersion: string;
  sourceUpdatedAt: string | null;
  freshness: 'fresh' | 'aging' | 'stale' | 'unavailable';
  mode: 'stable' | 'early';
  partial: boolean;
  data: { currentPatchPeriod: string | null; items: readonly unknown[] };
};

/** Composition validates both patch discovery and the requested dataset before use. */
export type PublicMetaStatisticsSource = {
  loadMeta: (
    format: PublicMetaStatisticsFormat,
    rank: SourceRank,
    period: SourcePeriod,
    coin: 'any_player',
    minGames: MinimumGames,
  ) => Promise<ValidatedMetaSlice>;
  loadCatalog: (format: ConstructedArchetypeFormat) => Promise<ConstructedArchetypeCatalog>;
  loadHistory: (
    format: ConstructedArchetypeFormat,
    archetype: string,
  ) => Promise<ConstructedArchetypeHistoryPoint[]>;
  loadAnalysis: (
    format: ConstructedArchetypeFormat,
    archetype: string,
  ) => Promise<ConstructedArchetypeAnalysis | null>;
};

export type PublicMetaSlice = {
  format: PublicMetaStatisticsFormat;
  rank: PublicMetaStatisticsRank;
  sourceRank: SourceRank;
  period: PublicMetaStatisticsPeriod;
  minGames: MinimumGames;
};
