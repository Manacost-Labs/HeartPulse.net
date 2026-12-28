import { canonicalPagePath } from '../app/routing/canonicalPagePath';
import { NAVIGATION_DATA } from '../app/routing/navigationData';
import { trackerPath, type TrackerLang } from '../app/routing/trackerPages';

/**
 * What the footer says, without markup: the site footer (`SiteFooter.tsx`) and
 * the server-built «data unavailable» page (`apps/public-web/lib/unavailablePage.ts`)
 * both read it. Section names and paths come from the menu data, so a renamed
 * section changes in one place.
 */
type NavigationId = (typeof NAVIGATION_DATA)[number]['id'];
export type FooterLink = { label: string; href: string; external?: boolean };
export type FooterColumn = { title: string; /** Set when the list is a navigation landmark. */ navLabel?: string; links: readonly FooterLink[] };

const navigationLink = (id: NavigationId, label?: string): FooterLink => {
  const route = NAVIGATION_DATA.find(item => item.id === id);
  if (!route) throw new Error(`Unknown navigation item ${id}`);
  return { label: label ?? route.label, href: canonicalPagePath(route.path) };
};

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  { title: 'HearthPulse', navLabel: 'Навигация по сайту', links: [
    navigationLink('home', 'О трекере'), { label: 'Для Полей сражений', href: trackerPath('battlegrounds', 'ru') },
    { label: 'Для Арены', href: trackerPath('arena', 'ru') }, { label: 'Муллиган', href: trackerPath('mulligan', 'ru') },
    { label: 'Для Mac и Linux', href: trackerPath('mac-linux', 'ru') }, { label: 'Мой профиль', href: '/?login' }] },
  { title: 'Манакост', links: [
    { label: 'Статистика Hearthstone', href: 'https://hs-manacost.ru/meta/', external: true },
    { label: 'Колоды', href: 'https://hs-manacost.ru/hearthstone-top-decks/', external: true }] },
  { title: 'Сообщество', links: [
    { label: 'Telegram', href: 'https://t.me/manacost_ru', external: true },
    { label: 'Boosty', href: 'https://boosty.to/kolodahearthstone', external: true }] },
  { title: 'Разработчикам', links: [
    navigationLink('developer-api', 'API для разработчиков'),
    { label: 'OpenAPI JSON', href: '/api/v1/openapi.json' }] },
];

export const FOOTER_LEGAL_LINKS: readonly FooterLink[] = [navigationLink('privacy'), navigationLink('terms')];

/** The footer in both languages. The English pages say which of the linked pages are in Russian. */
export const FOOTER_COPY: Record<TrackerLang, {
  label: string; legalLabel: string; rights: string; trademark: string;
  columns: readonly FooterColumn[]; legal: readonly FooterLink[];
}> = {
  ru: {
    label: 'Подвал сайта', legalLabel: 'Правовые документы', rights: 'Все права защищены.',
    trademark: 'Hearthstone® — зарегистрированная торговая марка Blizzard Entertainment.',
    columns: FOOTER_COLUMNS, legal: FOOTER_LEGAL_LINKS,
  },
  en: {
    label: 'Site footer', legalLabel: 'Legal documents', rights: 'All rights reserved.',
    trademark: 'Hearthstone® is a registered trademark of Blizzard Entertainment.',
    columns: [
      { title: 'HearthPulse', navLabel: 'Site navigation', links: [
        { label: 'The tracker', href: trackerPath('home', 'en') },
        { label: 'For Battlegrounds', href: trackerPath('battlegrounds', 'en') }, { label: 'For Arena', href: trackerPath('arena', 'en') },
        { label: 'Mulligan', href: trackerPath('mulligan', 'en') }, { label: 'For Mac and Linux', href: trackerPath('mac-linux', 'en') },
        { label: 'My profile (in Russian)', href: '/?login' }] },
      { title: 'Manacost, in Russian', links: [
        { label: 'Hearthstone statistics', href: 'https://hs-manacost.ru/meta/', external: true },
        { label: 'Decks', href: 'https://hs-manacost.ru/hearthstone-top-decks/', external: true }] },
      { title: 'Community, in Russian', links: [
        { label: 'Telegram', href: 'https://t.me/manacost_ru', external: true },
        { label: 'Boosty', href: 'https://boosty.to/kolodahearthstone', external: true }] },
      { title: 'Developers', links: [
        navigationLink('developer-api', 'Developer API'), { label: 'OpenAPI JSON', href: '/api/v1/openapi.json' }] },
    ],
    legal: [navigationLink('privacy', 'Privacy policy (in Russian)'), navigationLink('terms', 'Terms of use (in Russian)')],
  },
};
