import { notFound } from 'next/navigation';
import { playerCabinetMetadata } from '@/apps/public-web/lib/playerCabinetMetadata';
import { DECK_ID_PATTERN } from '@/shared/playerCabinetIds';

type Props = { params: Promise<{ deckId: string }> };

export const metadata = playerCabinetMetadata({ section: 'standard', deckId: '' });

// The section's layout renders the page of the address (ui/PlayerCabinetBody.tsx); the route gives it a title and a 404.
export default async function Page({ params }: Props) {
  const { deckId } = await params;
  if (!DECK_ID_PATTERN.test(deckId)) notFound();
  return null;
}
