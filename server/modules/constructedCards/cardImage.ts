import type { Request, Response } from 'express';

/** `small` and `medium` are smaller copies of `thumb` (server/cardImageDerivedVariants.ts). */
export type CardImageVariant = 'thumb' | 'full' | 'small' | 'medium' | 'tile' | 'row' | 'portrait';

export type CardImageResponseOptions = {
  immutableCacheHeader?: string;
  fallbackCacheHeader?: string;
  unavailableBody?: unknown;
};

export type CardImageResponder = (
  request: Request,
  response: Response,
  cardId: string,
  variant: CardImageVariant,
  options?: CardImageResponseOptions,
) => Promise<void>;

export function normalizeCardImageId(value: unknown): string | null {
  const cardId = String(value ?? '').trim();
  if (!/^(?:[A-Za-z0-9_]{1,80}|blizzard:[1-9][0-9]{0,18})$/.test(cardId)) return null;
  return cardId;
}
