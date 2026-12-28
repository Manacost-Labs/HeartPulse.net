import { playerCabinetMetadata } from '@/apps/public-web/lib/playerCabinetMetadata';

export const metadata = playerCabinetMetadata({ section: 'battlegrounds' });

// The section's layout renders the page of the address (ui/PlayerCabinetBody.tsx); the route gives it a title and a 404.
export default function Page() {
  return null;
}
