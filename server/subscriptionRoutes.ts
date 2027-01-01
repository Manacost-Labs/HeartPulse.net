import { Router, type Request, type Response } from 'express';
import { asyncHandler } from './shared/http/asyncHandler.js';

export function createSubscriptionEmailConfirmation<User extends object, Status>(dependencies: {
  confirm: (request: Request, response: Response) => User | void;
  serialize: (user: User) => unknown;
  refreshSubscription: (user: User, force: boolean) => Promise<Status>;
  unavailableStatus: (message: string) => Status;
}) {
  return asyncHandler(async (request, response) => {
    const user = dependencies.confirm(request, response);
    if (!user) return;
    // Confirmation already consumed the code. A failed refresh must not ask for it again.
    let subscription: Status;
    // Leave time for the response within the 20s browser deadline. The refresh can finish caching.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Subscription refresh timed out')), 5_000);
    });
    try {
      subscription = await Promise.race([dependencies.refreshSubscription(user, true), deadline]);
    } catch {
      subscription = dependencies.unavailableStatus('Не удалось проверить подписку. Попробуйте ещё раз.');
    } finally {
      clearTimeout(timer);
    }
    response.json({ success: true, user: dependencies.serialize(user), subscription });
  });
}

export type SubscriptionRouterDependencies<User, Status> = {
  userAuth: (request: Request) => User | null;
  refreshSubscription: (user: User, force: boolean) => Promise<Status>;
  unavailableStatus: (message: string) => Status;
  setPrivateNoStore: (response: Response) => void;
};

export function createSubscriptionRouter<User, Status>(dependencies: SubscriptionRouterDependencies<User, Status>): Router {
  const router = Router();

  const handle = async (request: Request, response: Response, force: boolean) => {
    dependencies.setPrivateNoStore(response);
    const user = dependencies.userAuth(request);
    if (!user) return response.status(401).json({ error: 'Требуется вход' });
    try {
      return response.json(await dependencies.refreshSubscription(user, force));
    } catch {
      return response.status(503).json(dependencies.unavailableStatus('Не удалось проверить подписку. Попробуйте ещё раз.'));
    }
  };

  router.get('/subscription/status', (request, response) => void handle(request, response, false));
  router.post('/subscription/refresh', (request, response) => void handle(request, response, true));
  return router;
}
