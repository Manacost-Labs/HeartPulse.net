import { notFound } from 'next/navigation';
import { playerCabinetMetadata } from '@/apps/public-web/lib/playerCabinetMetadata';
import { HERO_CARD_ID_PATTERN } from '@/shared/playerCabinetIds';

type Props = { params: Promise<{ heroCardId: string }> };

export const metadata = playerCabinetMetadata({ section: 'battlegrounds', heroCardId: '' });

// The section's layout renders the page of the address (ui/PlayerCabinetBody.tsx); the route gives it a title and a 404.
export default async function Page({ params }: Props) {
  const { heroCardId } = await params;
  if (!HERO_CARD_ID_PATTERN.test(heroCardId)) notFound();
  return null;
}
