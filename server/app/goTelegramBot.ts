import { normalizeTelegramLinkCode, telegramBotIdentityPayload, telegramLinkedMessage } from '../modules/telegramAuth/public.js';

type BotDependencies<User> = {
  linkTelegram: (telegramId: string, code: string) => Promise<string | null>;
  currentSubscriptionOwner: (id: string) => Promise<User | null>;
  refreshSubscriptionForUser: (user: User, force: boolean) => Promise<{ hasAccess: boolean; stale?: boolean }>;
  send: (chatId: string, text: string) => Promise<void>;
};

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

/** The webhook guard authenticates the update. Only Go can select and link the account. */
export async function goTelegramBot<User extends { id: string; telegramId?: string }>(
  message: unknown, deps: BotDependencies<User>,
) {
  if (!record(message) || !record(message.from) || message.from.is_bot !== false
      || !record(message.chat) || message.chat.type !== 'private') return;
  const id = telegramBotIdentityPayload(message.from)?.id;
  if (typeof id !== 'string' || telegramBotIdentityPayload(message.chat)?.id !== id) return;
  const code = typeof message.text === 'string' && normalizeTelegramLinkCode(message.text);
  if (!code) return deps.send(id, 'Отправьте сюда ID-код из профиля hearthpulse.net. Код действует ограниченное время.');

  let accountId: string | null;
  try {
    accountId = await deps.linkTelegram(id, code);
  } catch {
    // A lost response may follow a commit. Never repeat the one-time request.
    return deps.send(id, 'Не удалось проверить результат привязки. Проверьте профиль на сайте.');
  }
  if (!accountId) return deps.send(id, 'Код не принят. Создайте новый код в профиле и попробуйте ещё раз.');

  await deps.send(id, 'Telegram привязан. Проверяю подписку и обновляю доступ на сайте...');
  const result = await telegramLinkedMessage(async () => {
    const owner = await deps.currentSubscriptionOwner(accountId);
    if (!owner || owner.id !== accountId || owner.telegramId !== id) throw new Error('Subscription owner changed');
    return deps.refreshSubscriptionForUser(owner, true);
  });
  await deps.send(id, result);
}
