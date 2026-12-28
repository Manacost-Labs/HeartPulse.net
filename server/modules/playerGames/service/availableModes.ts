import type { CountStatisticsEventsByField, GameEventType } from '../model/events.js';
import type { AvailableModes } from '../model/stats.js';

const total = (counts: Partial<Record<string, number>>): number =>
  Object.values(counts).reduce<number>((sum, count) => sum + (count ?? 0), 0);

/**
 * Readable version 2 games and runs per tab. Each counts by a field that every
 * readable payload has at its top level (the stored wire shape); a row stored
 * with a `statisticsError` has none of them, so it opens no tab.
 */
export function countModes(countByField: CountStatisticsEventsByField, userId: string, until: number | null): AvailableModes {
  const bound = until === null ? undefined : new Date(until).toISOString();
  const count = (type: GameEventType, field: string) => countByField(userId, type, 2, field, bound);
  const queues = count('battlegrounds_match', 'duos');
  const formats = count('constructed_match', 'format');
  const solo = queues['0'] ?? 0;
  const duos = queues['1'] ?? 0;
  // Arena games and runs all carry `underground`, normal and Underground runs alike.
  const arena = total(count('arena_match', 'underground')) + total(count('arena_run', 'underground'));
  return {
    modes: { battlegrounds: solo + duos, standard: formats.standard ?? 0, wild: formats.wild ?? 0, arena },
    battlegroundsQueues: { solo, duos },
  };
}
