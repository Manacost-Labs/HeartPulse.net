/** The bridge may return subscription evidence only for the current contact.
 * Level permissions and grace periods remain application policy. */
export type BoostyEvidence = {
  found: boolean;
  active: boolean;
  stale: boolean;
  levelName: string;
  price: number;
  willRenew?: boolean;
  dates?: { nextPaymentAt: string | null };
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDates(value: unknown): boolean {
  if (!object(value) || Object.keys(value).length !== 1) return false;
  const date = value.nextPaymentAt;
  return date === null || (typeof date === 'string' && Number.isFinite(Date.parse(date)));
}

const fields = new Set(['found', 'active', 'stale', 'levelName', 'price', 'willRenew', 'dates']);

export function boostyEvidence(raw: unknown, accountId: string, address: string): BoostyEvidence {
  if (!address || !object(raw) || Object.keys(raw).length !== 3 ||
      raw.accountId !== accountId || raw.boostyEmail !== address) throw new Error('Invalid subscription owner');
  const result = raw.subscription;
  if (!object(result) || !Object.keys(result).every(key => fields.has(key)) ||
      typeof result.found !== 'boolean' || typeof result.active !== 'boolean' || typeof result.stale !== 'boolean' ||
      typeof result.levelName !== 'string' || typeof result.price !== 'number' ||
      !Number.isSafeInteger(result.price) || result.price < 0 ||
      (result.active && (result.stale || !result.found)) ||
      ('willRenew' in result && typeof result.willRenew !== 'boolean') ||
      ('dates' in result && !validDates(result.dates))) {
    throw new Error('Invalid subscription evidence');
  }
  return result as BoostyEvidence;
}
