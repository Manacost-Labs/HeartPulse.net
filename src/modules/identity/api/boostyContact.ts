import { fetchWithDeadline } from '../../../shared/http/fetchWithDeadline';
import { authErrorFromPayload, authUserFromSuccessPayload } from '../model/authUser';
import type { SubscriptionStatus } from '../../subscriptions/public';

export function boostyContactChecked(detail: SubscriptionStatus['boosty'] | undefined) {
  return detail?.checked === true && !detail.stale && !detail.providerUnavailable && !detail.grace;
}

async function postContact(action: 'request' | 'confirm', email: string, code?: string) {
  const response = await fetchWithDeadline('/api/subscription/email/' + action, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Request': '1' },
    body: JSON.stringify({ email, code }),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result !== 'object' || !('success' in result) || result.success !== true) {
    throw new Error(authErrorFromPayload(result) || 'Не удалось подтвердить почту Boosty');
  }
  return result;
}

export async function requestBoostyContact(email: string) {
  const result = await postContact('request', email);
  return 'message' in result && typeof result.message === 'string' ? result.message : 'Если адрес доступен, на него придёт код.';
}

/** Go confirms only the contact. Refresh the subscription separately, keeping the sign-in address intact. */
export async function confirmBoostyContact(email: string, code: string, accountId: string) {
  const result = await postContact('confirm', email, code);
  const failure = 'Не удалось подтвердить почту Boosty';
  if (!accountId) throw new Error(failure);
  if ('accountId' in result) {
    if (result.accountId !== accountId || Object.keys(result).length !== 2) throw new Error(failure);
    return null;
  }
  const user = authUserFromSuccessPayload(result);
  if (!user || user.id !== accountId || !('subscription' in result) || !result.subscription ||
      typeof result.subscription !== 'object' || !('hasAccess' in result.subscription) ||
      typeof result.subscription.hasAccess !== 'boolean') throw new Error(failure);
  return { user, subscription: result.subscription as SubscriptionStatus };
}
