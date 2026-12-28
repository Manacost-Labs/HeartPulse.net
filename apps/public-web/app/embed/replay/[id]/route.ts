import 'server-only';
import { embedDocument, embedIsDark, embedMessage, embedResponse } from '@/apps/public-web/lib/embedDocument';
import { replayEmbedBody } from '@/apps/public-web/lib/embedBodies';
import { loadPublicReplay } from '@/apps/public-web/lib/publicReplay';
import { replayShareText, replayUrls } from '@/apps/public-web/lib/replayShare';

export const dynamic = 'force-dynamic';

/** `/embed/replay/<id>/`: a web replay for other sites' iframes (Manacost articles, forums) and the player's game page (`?theme=dark`). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const dark = embedIsDark(request);
  const replay = await loadPublicReplay(id);
  if (replay === 'unavailable') return embedMessage('Реплей временно недоступен. Обновите страницу через минуту.', 503, dark);
  if (!replay) return embedMessage('Реплей не найден: возможно, автор его удалил.', 404, dark);
  const { title } = replayShareText(replay);
  const hasBoard = replay.kind === 'battlegrounds' && replay.summary.finalBoard.length > 0;
  // Revalidated on every view, so a replay its author deleted disappears from other sites at once.
  return embedResponse(embedDocument({ title: `${title} — Hearthpulse`, body: replayEmbedBody(replay), back: replayUrls(replay.id).page, script: hasBoard ? 'board' : false, dark }), 200, 'no-cache');
}
