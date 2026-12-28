import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useGameDetail } from '../../hooks/cabinetData';
import type { GameDetail, GameDetailAnswer } from '../../model/cabinet';
import { CLASS_GENITIVE } from '../../model/cabinetGames';
import { cabinetHref, cabinetPath, gamePath } from '../../model/cabinetRoutes';
import { CLASS_LABELS, MODE_LABELS, cardImageUrl, formatDuration, formatGameDate, formatNumber, formatSigned, rankLabel } from '../../model/format';
import type { LadderRank } from '../../model/stats';
import { CabinetGameBattlegrounds } from './CabinetGameBattlegrounds';
import { CabinetDuelSides, CabinetGameDuel } from './CabinetGameDuel';
import { CabinetEmpty, CabinetError, CabinetKpis, CabinetPageHeader, CabinetSection, CabinetSkeleton, type CabinetKpi } from './CabinetParts';
import './CabinetGames.css';
import './CabinetGame.css';

const RESULT = { win: 'Победа', loss: 'Поражение', tie: 'Ничья' } as const;
const TONE = { win: 'better', loss: 'worse', tie: undefined } as const;
const HISTORY = { href: cabinetPath({ section: 'games' }), label: 'История игр' };

const signTone = (value: number) => (value === 0 ? undefined : value > 0 ? 'better' as const : 'worse' as const);
const turnOrder = (wentFirst: boolean | null): CabinetKpi[] =>
  (wentFirst === null ? [] : [{ label: 'Ход', value: wentFirst ? 'Первым' : 'Вторым', caption: wentFirst ? undefined : 'с монеткой' }]);

function header(game: GameDetail, names: Record<string, string>): { kind: string; title: string } {
  if (game.mode === 'battlegrounds') {
    const detail = game.battlegrounds;
    return { kind: `${MODE_LABELS.battlegrounds}${detail.duos ? ', дуо' : ''}`, title: `${names[detail.heroCardId] ?? 'Герой'}: ${detail.placement}-е место` };
  }
  const { playerClass, opponentClass } = game.mode === 'arena' ? game.arena : game.constructed;
  const kind = game.mode === 'arena'
    ? `${game.arena.underground ? 'Подпольная арена' : MODE_LABELS.arena}, игра ${game.arena.gameNumber}`
    : `${MODE_LABELS[game.mode]}, ${game.constructed.ranked ? 'рейтинговая игра' : 'обычная игра'}`;
  return { kind, title: `${RESULT[game.result]}: ${CLASS_LABELS[playerClass]} против ${CLASS_GENITIVE[opponentClass]}` };
}

/** «Легенда» with «№820» under it: the place is too long for one line of a narrow tile. */
function rankFact(before: LadderRank | null, after: LadderRank | null): CabinetKpi[] {
  const shown = after ?? before;
  if (!shown) return [];
  const [value, place] = rankLabel(shown).split(' №');
  const was = before && after && rankLabel(before) !== rankLabel(after) ? `до игры ${rankLabel(before)}` : null;
  return [{ label: after ? 'Ранг' : 'Ранг до игры', value, caption: [place && `№${place}`, was].filter(Boolean).join(', ') || undefined }];
}

function ratingFacts(before: number | null, after: number | null): CabinetKpi[] {
  if (after === null) return before === null ? [] : [{ label: 'Рейтинг до игры', value: formatNumber(before) }];
  if (before === null) return [{ label: 'Рейтинг', value: formatNumber(after) }];
  return [
    { label: 'Рейтинг', value: formatNumber(after), caption: `до игры ${formatNumber(before)}` },
    { label: 'Изменение', value: formatSigned(after - before), tone: signTone(after - before) },
  ];
}

function facts(game: GameDetail): CabinetKpi[] {
  const length: CabinetKpi = { label: 'Длительность', value: formatDuration(game.durationSeconds),
    caption: game.turns === null ? undefined : `ходов: ${formatNumber(game.turns)}` };
  if (game.mode === 'battlegrounds') {
    const { ratingBefore, ratingAfter, tavernTier, placement } = game.battlegrounds;
    return [{ label: 'Место', value: `${placement}-е`, tone: TONE[game.result] }, ...ratingFacts(ratingBefore, ratingAfter), length,
      ...(tavernTier === null ? [] : [{ label: 'Уровень таверны', value: tavernTier }])];
  }
  const result: CabinetKpi = { label: 'Итог', value: RESULT[game.result], tone: TONE[game.result] };
  if (game.mode === 'arena') {
    const { winsBefore, lossesBefore, wentFirst } = game.arena;
    return [result, length,
      ...(winsBefore === null || lossesBefore === null ? [] : [{ label: 'Счёт забега до игры', value: `${winsBefore}–${lossesBefore}` }]),
      ...turnOrder(wentFirst)];
  }
  const { ranked, rankBefore, rankAfter, wentFirst } = game.constructed;
  return [result, length, ...(ranked ? rankFact(rankBefore, rankAfter) : []), ...turnOrder(wentFirst)];
}

/** The games played right before and after this one. */
function Neighbours({ previousId, nextId }: Pick<GameDetailAnswer, 'previousId' | 'nextId'>) {
  if (!previousId && !nextId) return null;
  return (
    <nav className="player-cabinet-neighbours" aria-label="Соседние игры">
      {previousId ? <a className="player-cabinet-link" href={gamePath(previousId)}><ArrowLeft size={15} aria-hidden="true" />Предыдущая игра</a> : null}
      {nextId ? <a className="player-cabinet-link" href={gamePath(nextId)}>Следующая игра<ArrowRight size={15} aria-hidden="true" /></a> : null}
    </nav>
  );
}

/** One game: its header, sides and numbers, the web replay when the account uploaded one, then what the mode knows. */
export function CabinetGameBody({ answer }: { answer: GameDetailAnswer }) {
  const { game, cards: names, cardMeta } = answer;
  const { kind, title } = header(game, names);
  return (
    <>
      <CabinetPageHeader back={HISTORY} title={title}
        description={<>{kind}, <time dateTime={new Date(game.startedAt).toISOString()}>{formatGameDate(game.startedAt)}</time></>}
        actions={<Neighbours previousId={answer.previousId} nextId={answer.nextId} />} />
      <div className="player-cabinet-stack">
        <CabinetSection id="cabinet-game" title="Как прошла игра" lead>
          {game.mode === 'battlegrounds' ? (
            <div className="player-cabinet-gamehero">
              <img className="player-cabinet-portrait" src={cardImageUrl(game.battlegrounds.heroCardId)} alt="" width={128} height={128} decoding="async" />
              <CabinetKpis items={facts(game)} />
            </div>
          ) : <><CabinetDuelSides game={game} /><CabinetKpis items={facts(game)} /></>}
        </CabinetSection>
        {game.replayId ? (
          <CabinetSection id="cabinet-game-replay" title="Повтор игры"
            actions={<a className="player-cabinet-link" href={`/replay/${encodeURIComponent(game.replayId)}/`}>Открыть повтор<ArrowRight size={15} aria-hidden="true" /></a>}>
            <iframe className="player-cabinet-replay" src={`/embed/replay/${encodeURIComponent(game.replayId)}/?theme=dark`} title="Повтор игры" loading="lazy" />
          </CabinetSection>
        ) : null}
        {game.mode === 'battlegrounds' ? <CabinetGameBattlegrounds game={game} names={names} cardMeta={cardMeta} /> : <CabinetGameDuel answer={answer} game={game} />}
      </div>
    </>
  );
}

/** The answer for a game that is missing, another account's or malformed: the API says 404 for each. */
export function CabinetGameNotFound() {
  return (
    <>
      <CabinetPageHeader back={HISTORY} title="Игра не найдена" />
      <CabinetEmpty title="Такой игры нет в вашей истории" text={(
        <a className="player-cabinet-link" href={cabinetHref({ section: 'games' })}>Вся история<ArrowRight size={15} aria-hidden="true" /></a>
      )} />
    </>
  );
}

/** `/me/games/<gameId>/` (docs/specs/player-stats-pages.md «Game»). */
export function CabinetGamePage({ gameId }: { gameId: string }) {
  const answer = useGameDetail(gameId);
  if (answer.status === 'error' && answer.notFound) return <CabinetGameNotFound />;
  if (answer.data) return <CabinetGameBody answer={answer.data} />;
  return (
    <>
      <CabinetPageHeader back={HISTORY} title="Игра" />
      {answer.status === 'error' ? <CabinetError message={answer.message} onRetry={answer.retry} /> : <CabinetSkeleton blocks={2} />}
    </>
  );
}
