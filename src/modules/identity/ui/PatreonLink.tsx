import React from 'react';

export const patreonLinkAction = '/api/auth/patreon/link-start';

export function PatreonLink({ url, label, small }: { url: string; label: string; small?: boolean }) {
  const className = 'account-button account-button--secondary' + (small ? ' account-button--small' : '');
  if (url !== patreonLinkAction) return <a className={className} href={url}>{label}</a>;
  return <form method="post" action={patreonLinkAction}>
    <button className={className} type="submit" aria-label={small ? `${label} Patreon` : undefined}>{label}</button>
  </form>;
}
