import { ShieldCheck } from 'lucide-react';

/** The view's title and what the reader agrees to; the same words stand while the rest loads. */
export function ApplicationConnectHeader() {
  return (
    <header className="application-connect__header">
      <span className="application-connect__brand-mark" aria-hidden="true">
        <img src="/arena-logo-icon-256.webp" alt="" width="72" height="72" />
      </span>
      <h1 id="application-connect-title">Подключить Manacost Tracker</h1>
      <p>
        Подтвердите вход на этом устройстве. Приложение получит отдельный токен,
        а ваш пароль останется только на Manacost.
      </p>
      <ul className="application-connect__trust" aria-label="Гарантии безопасности">
        <li><ShieldCheck size={18} aria-hidden="true" /> Пароль не передаётся</li>
        <li><ShieldCheck size={18} aria-hidden="true" /> Доступ можно отозвать</li>
      </ul>
    </header>
  );
}
