import type { DatabaseSync } from 'node:sqlite';
import { AdminUserMutationError } from '../adminUserMutationRoutes.js';

type Command = { accountId: string; revision: number; blocked: boolean };
type Send = (command: Command) => Promise<unknown>;
const pending = () => new AdminUserMutationError(503, 'Изменение ожидает подтверждения сервиса входа');

/** A single pending revision per account. Keep acknowledged counters across restarts. */
export function createBlockOutbox(db: DatabaseSync, send: Send) {
  db.exec(`CREATE TABLE IF NOT EXISTS identity_block_commands (
    account_id TEXT PRIMARY KEY NOT NULL,
    revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
    blocked INTEGER NOT NULL CHECK (blocked IN (0,1)),
    pending INTEGER NOT NULL CHECK (pending IN (0,1)),
    attempted INTEGER NOT NULL DEFAULT 0
  )`);
  const queued = db.prepare(`SELECT revision, blocked FROM identity_block_commands WHERE account_id=? AND pending=1`);
  function ensureReady(id: string) {
    if (queued.get(id)) throw pending();
  }
  // The caller persists the returned local marker in its admin transaction.
  function stage(id: string, value: boolean, marker: string) {
    if (!db.isTransaction) throw new Error('Admin transaction required');
    ensureReady(id);
    const user = db.prepare('SELECT blocked_at FROM users WHERE id=?').get(id);
    if (!user || value !== Boolean(marker)) throw new Error('Invalid account update');
    const before = String(user.blocked_at || '');
    if (Boolean(before) === value) return before;
    db.prepare(`INSERT INTO identity_block_commands (account_id,revision,blocked,pending)
      VALUES (?,1,?,1) ON CONFLICT(account_id) DO UPDATE SET revision=revision+1,
      blocked=excluded.blocked, pending=1, attempted=0`).run(id, Number(value));
    return marker || before;
  }
  async function deliver(id: string) {
    const row = queued.get(id);
    if (!row) return;
    const revision = Number(row.revision);
    const blocked = Boolean(row.blocked);
    db.prepare('UPDATE identity_block_commands SET attempted=? WHERE account_id=? AND revision=?')
      .run(Date.now(), id, revision);
    const result = await send({ accountId: id, revision, blocked });
    if (!result || typeof result !== 'object' || Object.keys(result).length !== 2 ||
      !('revision' in result) || result.revision !== revision ||
      !('blocked' in result) || result.blocked !== blocked) throw pending();

    db.exec('BEGIN IMMEDIATE');
    try {
      const ack = db.prepare(`UPDATE identity_block_commands SET pending=0
        WHERE account_id=? AND revision=? AND pending=1 AND blocked=?`).run(id, revision, Number(blocked));
      if (ack.changes && !blocked) {
        const updated = db.prepare('UPDATE users SET blocked_at=NULL WHERE id=? AND blocked_at IS NOT NULL').run(id);
        if (!updated.changes) throw pending();
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  let flushing = false;
  async function flush() {
    if (flushing) return;
    flushing = true;
    try {
      const batch = db.prepare(`SELECT account_id FROM identity_block_commands WHERE pending=1
        ORDER BY attempted,account_id LIMIT 10`).all();
      for (const row of batch) {
        try { await deliver(String(row.account_id)); }
        catch { console.warn('Identity block confirmation pending'); }
      }
    } finally { flushing = false; }
  }
  return { ensureReady, stage, deliver, flush };
}

export function startBlockDelivery(db: DatabaseSync, send: Send) {
  const outbox = createBlockOutbox(db, send);
  const retry = () => { void outbox.flush().catch(() => console.warn('Identity block queue unavailable')); };
  const timer = setInterval(retry, 30_000).unref();
  retry();
  return { ...outbox, stop: () => clearInterval(timer) };
}
