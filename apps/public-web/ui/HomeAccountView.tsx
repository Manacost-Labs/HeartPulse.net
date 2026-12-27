'use client';

import dynamic from 'next/dynamic';
import { lazy } from 'react';
import { AccountPlanCardSlot, LoginCardSkeleton, type AuthUser } from '@/src/modules/identity/public';
import '@/src/shared/ui/LoadingSurface.css';
import '@/src/modules/identity/ui/LoginCardSkeleton.css';

const ReaderAccountRoute = dynamic(() => import('@/src/modules/browserIdentity/public'), {
  ssr: false,
  loading: () => <LoginCardSkeleton />,
});

// The Valyro plan card lives outside the identity module (modules may not
// import src/vendor); it loads only when a subscriber's plan is on screen.
const AccountBillingPlanCard = lazy(() => import('@/src/features/AccountBillingPlanCard'));

/** Account route view for `/?login`, split out of the `/` landing bundle. */
export default function HomeAccountView({ user, checking, onAuthChange }: {
  user: AuthUser | null;
  checking: boolean;
  onAuthChange: (user: AuthUser | null) => void;
}) {
  return (
    <AccountPlanCardSlot.Provider value={AccountBillingPlanCard}>
      <ReaderAccountRoute connect={false} user={user} checking={checking} onChange={onAuthChange} />
    </AccountPlanCardSlot.Provider>
  );
}
