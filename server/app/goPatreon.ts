type Call = (path: string, payload: object) => Promise<unknown>;
const validState = (state: unknown): state is string => typeof state === 'string'
  && state.length === 43 && Buffer.from(state, 'base64url').toString('base64url') === state;

export function validPatreonSubject(subject: unknown): subject is string {
  return typeof subject === 'string' && subject.length > 0 && subject.trim() === subject
    && Buffer.byteLength(subject) <= 200 && !/[\p{Cs}\p{Cc}]/u.test(subject);
}

export function patreonBridge(call: Call) {
  return {
    async begin(sessionToken: string) {
      const result = await call('/internal/v1/patreon/begin', { sessionToken });
      if (!result || typeof result !== 'object' || Object.keys(result).length !== 1
          || !('state' in result) || !validState(result.state)) throw new Error('Patreon start failed');
      return result.state;
    },
    async finish(state: string, sessionToken: string, subject: string) {
      if (!validState(state) || !validPatreonSubject(subject)) throw new Error('Invalid Patreon identity');
      const result = await call('/internal/v1/patreon/finish', { state, sessionToken, subject });
      if (!result || typeof result !== 'object' || Object.keys(result).length !== 2) throw new Error('Patreon denied');
      const { accountId, sessionToken: issued } = result as Record<string, unknown>;
      if (typeof accountId !== 'string' || !accountId || Buffer.byteLength(accountId) > 255 || /[:\x00]/.test(accountId)
          || typeof issued !== 'string' || (sessionToken ? issued !== '' : !/^[A-Z2-7]{26}$/.test(issued))) {
        throw new Error('Invalid Patreon result');
      }
      return { accountId, sessionToken: issued };
    },
  };
}

export type PatreonBridge = ReturnType<typeof patreonBridge>;
