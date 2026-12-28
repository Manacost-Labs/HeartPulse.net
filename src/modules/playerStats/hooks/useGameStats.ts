import { useContext, useEffect, useState } from 'react';
import { answerIsFresh, dropAnswersOf, keptAnswer, loadAnswer, SessionChangedError } from '../api/cabinetCache';
import { fetchGameStats, GameStatsNotFoundError, gameStatsUrl, statsBase } from '../api/gameStatsApi';
import type { PlayerStats, PlayerStatsQuery } from '../model/stats';
import { GameStatsSourceContext } from './gameStatsSource';

export type GameStatsState =
  | { status: 'loading'; stats: PlayerStats | null }
  | { status: 'ready'; stats: PlayerStats }
  | { status: 'error'; stats: PlayerStats | null; message: string };

type Loaded = { key: string; stats: PlayerStats } | null;

/**
 * Loads one mode's statistics and reloads when a filter changes. While the
 * next answer loads the previous one stays on screen, so a filter switch does
 * not collapse the layout; after a failure only an answer for the current
 * filters is shown, never one for other filters. A public profile's answers are kept in the tab
 * (`cabinetCache`), so a mode or period opened before shows at once.
 */
export function useGameStats(query: PlayerStatsQuery, attempt = 0): GameStatsState {
  const { mode, period, duos, mmr } = query;
  const source = useContext(GameStatsSourceContext);
  const key = gameStatsUrl({ mode, period, duos, mmr }, source);
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  useEffect(() => {
    let active = true;
    setFailure(null);
    const kept = source ? keptAnswer<PlayerStats>(key) : null;
    if (kept) setLoaded({ key, stats: kept });
    if (kept && answerIsFresh(key)) return undefined;
    const load = () => fetchGameStats({ mode, period, duos, mmr }, undefined, source);
    // A public answer does not depend on who asks: after a sign-in elsewhere it is simply asked for again.
    (source ? loadAnswer(key, load).catch(error => { if (error instanceof SessionChangedError) return load(); throw error; }) : load())
      .then(stats => { if (active) setLoaded({ key, stats }); })
      .catch((error: unknown) => {
        // The owner closed the profile: everything the tab kept of it goes too.
        const gone = error instanceof GameStatsNotFoundError;
        if (gone) dropAnswersOf(`${statsBase(source)}?`);
        if (!active || (kept && !gone)) return;
        if (gone) setLoaded(null);
        setFailure({ key, message: error instanceof Error ? error.message : 'Не удалось загрузить статистику' });
      });
    return () => { active = false; };
  }, [key, mode, period, duos, mmr, attempt, source]);

  const shown = loaded?.key === key ? loaded.stats : source ? keptAnswer<PlayerStats>(key) : null;
  if (failure?.key === key) return { status: 'error', stats: shown, message: failure.message };
  if (shown) return { status: 'ready', stats: shown };
  return { status: 'loading', stats: loaded?.stats.mode === mode ? loaded.stats : null };
}
