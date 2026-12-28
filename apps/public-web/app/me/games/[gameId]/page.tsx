import { notFound } from 'next/navigation';
import { playerCabinetMetadata } from '@/apps/public-web/lib/playerCabinetMetadata';
import { GAME_ID_PATTERN } from '@/shared/playerCabinetIds';

type Props = { params: Promise<{ gameId: string }> };

export const metadata = playerCabinetMetadata({ section: 'games', gameId: '' });

// The section's layout renders the page of the address (ui/PlayerCabinetBody.tsx); the route gives it a title and a 404.
export default async function Page({ params }: Props) {
  const { gameId } = await params;
  if (!GAME_ID_PATTERN.test(gameId)) notFound();
  return null;
}
