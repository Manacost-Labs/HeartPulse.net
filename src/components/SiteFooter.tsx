import './SiteFooter.css';
import type { TrackerLang } from '../app/routing/trackerPages';
import { FOOTER_COPY, type FooterColumn } from './siteFooterContent';

const linkProps = (external?: boolean) => (external ? { target: '_blank', rel: 'noopener noreferrer' } : {});

const footerList = (column: FooterColumn) => (
  <ul className="arena-footer__links">
    {column.links.map(link => (
      <li key={link.href}><a href={link.href} className="arena-footer__link" {...linkProps(link.external)}>{link.label}</a></li>
    ))}
  </ul>
);

export default function SiteFooter({ lang = 'ru' }: { onNavigate?: (tab: string) => void; lang?: TrackerLang }) {
  const copy = FOOTER_COPY[lang];
  const year = new Date().getFullYear();
  return (
    <footer
      className="arena-footer"
      lang={lang}
      aria-label={copy.label}
    >
      <div className="arena-footer__columns">
        {copy.columns.map(column => (
          <div className="arena-footer__section" key={column.title}>
            <p className="arena-footer__heading">{column.title}</p>
            {column.navLabel
              ? <nav aria-label={column.navLabel}>{footerList(column)}</nav>
              : footerList(column)}
          </div>
        ))}
      </div>

      <div className="arena-footer__legal">
        <p>© 2024–{year} Manacost. {copy.rights}</p>
        <nav className="arena-footer__legal-links" aria-label={copy.legalLabel}>
          {copy.legal.map(link => <a key={link.href} href={link.href} className="arena-footer__link">{link.label}</a>)}
        </nav>
        <p>{copy.trademark}</p>
      </div>
    </footer>
  );
}
