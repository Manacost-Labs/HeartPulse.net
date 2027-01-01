/** Preserve the exact subject. Trimming or truncation can select another account. */
export function adminAccountId(value: unknown): string {
  return typeof value === 'string' && value === value.trim() && Buffer.byteLength(value) <= 255
    && !value.includes(':') && !value.includes('\0') ? value : '';
}
