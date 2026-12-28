import type { ReactNode } from 'react';

/** A section's heading: the title, one line about it and the actions of the whole section. */
export default function AccountSectionHead({ id, title, description, aside }: {
  id: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="account-section__head">
      <div className="account-section__heading">
        <h2 id={id}>{title}</h2>
        {description && <p className="account-section__description">{description}</p>}
      </div>
      {aside && <div className="account-section__aside">{aside}</div>}
    </header>
  );
}
