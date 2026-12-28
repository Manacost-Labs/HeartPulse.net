'use client';

import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { trackerPath, type TrackerPage } from '@/src/app/routing/trackerPages';
import { SceneWorld } from './SceneWorld';
import { TrackerProfileLink } from './TrackerProfileLink';
import { TrackerSections } from './TrackerSections';
import type { MenuCopy, MenuGroup, MenuItem } from './trackerMenuCopy';
import { SIGN_IN_URL, SHOW_STOP_EVENT, sceneData, sceneFile, type LandingLang, type SceneId, type ShowStop } from './trackerScenes';

/** Below this width the panel of features becomes the full-screen menu of a phone. */
const COMPACT = '(max-width: 1023px)';
/** A preview is a third of the page on a computer and the width of the screen on a phone. */
const PREVIEW_SIZES = '(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 400px';
/** Smaller movements are a finger resting on the screen, not a direction. */
const SCROLL_STEP = 6;
/** The bar with the row of sections under it: a band above this line is the one being read. */
const READING_LINE = 120;

/** The live picture of a group: the camera goes to the part of the table that the reader points at. */
function Preview({ group, lang, pointed }: { group: MenuGroup; lang: LandingLang; pointed: number | null }) {
  const scenes = useMemo(() => [...new Set(group.items.flatMap(item => (item.scene ? [item.scene] : [])))]
    .map(id => ({ id, data: sceneData(id, lang) })), [group, lang]);
  const pictures = group.items.flatMap(item => (item.picture ? [item.picture] : []));
  const item = pointed === null ? undefined : group.items[pointed];
  const shown: SceneId | string | undefined = item?.scene ?? item?.picture ?? group.cover;
  return (
    <div className="tl-menu__stage" aria-hidden="true">
      {scenes.map(({ id, data }) => (
        <div key={id} className="tl-menu__layer" data-shown={id === shown}>
          <SceneWorld data={data} lang={lang} stop={item?.scene === id ? item.stop : undefined} sizes={PREVIEW_SIZES} />
        </div>
      ))}
      {pictures.map(name => (
        <img key={name} className="tl-menu__layer" data-shown={name === shown} src={name.startsWith('/') ? name : sceneFile(name)}
          alt="" loading="lazy" decoding="async" />
      ))}
    </div>
  );
}

function Group({ group, lang, path, onChoose }: { group: MenuGroup; lang: LandingLang; path: string; onChoose: () => void }) {
  const [pointed, setPointed] = useState<number | null>(null);
  const choose = (item: MenuItem) => {
    onChoose();
    if (!item.scene || !item.stop || !item.href.startsWith('#')) return;
    dispatchEvent(new CustomEvent<ShowStop>(SHOW_STOP_EVENT, { detail: { scene: item.scene, stop: item.stop } }));
  };
  return (
    <section className="tl-menu__group" onPointerLeave={() => setPointed(null)}>
      <Preview group={group} lang={lang} pointed={pointed} />
      <h2>{group.title}</h2>
      <ul>
        {group.items.map((item, index) => (
          <li key={item.label}>
            <a href={item.href} aria-current={item.href === path ? 'page' : undefined} onPointerEnter={() => setPointed(index)} onFocus={() => setPointed(index)} onClick={() => choose(item)}>{item.label}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The bar and the menu of the tracker pages. The menu is a native popover, so it opens before React
 * hydrates and closes on Escape or a press outside by itself; a browser without popovers gets the same
 * menu through `data-open`. The bar leaves while the reader scrolls
 * down, returns on the way up and takes the colour of the band it lies on. The row of sections appears
 * after the first screen and stays when the bar leaves.
 */
export function TrackerHeader({ lang, page, copy }: { lang: LandingLang; page: TrackerPage; copy: MenuCopy }) {
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [native, setNative] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Nothing on the first screen; an empty name on the last one, which has no link of its own.
  const [section, setSection] = useState<string>();
  const menuId = `tracker-menu-${lang}`;
  const path = trackerPath(page, lang);
  const other = lang === 'ru' ? 'en' : 'ru';
  const close = () => {
    if (native) menuRef.current?.hidePopover();
    else setOpen(false);
  };
  const toggle = native ? undefined : () => setOpen(value => !value);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const supported = typeof menu.showPopover === 'function';
    setNative(supported);
    const follow = () => setOpen(menu.matches(':popover-open'));
    // A menu opened before hydration has already sent its event.
    if (supported) {
      follow();
      menu.addEventListener('toggle', follow);
    }
    // Back from another page must not land on an open menu.
    const leave = () => (supported ? menu.hidePopover() : setOpen(false));
    addEventListener('pagehide', leave);
    return () => {
      menu.removeEventListener('toggle', follow);
      removeEventListener('pagehide', leave);
    };
  }, []);

  useEffect(() => {
    let last = scrollY;
    const follow = () => {
      const header = headerRef.current;
      if (!header) return;
      const height = header.offsetHeight;
      const bands = [...document.querySelectorAll<HTMLElement>(`#tracker-${lang} > .tl-band`)];
      const band = bands.filter(item => item.getBoundingClientRect().top <= READING_LINE).at(-1) ?? bands[0];
      if (band) header.style.setProperty('--ground', getComputedStyle(band).getPropertyValue('--ground'));
      setSection(band === bands[0] ? undefined : band?.id);
      setScrolled(scrollY > height * 4);
      if (Math.abs(scrollY - last) < SCROLL_STEP) return;
      const down = scrollY > last && scrollY > height * 2;
      last = scrollY;
      setHidden(down);
      if (!down || matchMedia(COMPACT).matches) return;
      menuRef.current?.hidePopover?.();
      setOpen(false);
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    return () => removeEventListener('scroll', follow);
  }, [lang]);

  // The document of the site is Russian; the English pages mark it for browsers and screen readers.
  useEffect(() => {
    if (lang === 'ru') return;
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = 'ru'; };
  }, [lang]);

  // The full-screen menu hides the page, so the keyboard stays between the bar and the menu.
  const keepFocus = (event: FocusEvent) => {
    if (!open || !matchMedia(COMPACT).matches || !event.relatedTarget || event.currentTarget.contains(event.relatedTarget)) return;
    toggleRef.current?.focus();
  };

  const closeOnEscape = (event: KeyboardEvent) => {
    if (!native && event.key === 'Escape') setOpen(false);
  };

  return (
    <header ref={headerRef} className="tl-header" data-hidden={(hidden && !open) || undefined} data-scrolled={scrolled || undefined} data-open={open || undefined} data-reading={section !== undefined || undefined}>
      <nav aria-label={copy.label} onBlur={keepFocus} onKeyDown={closeOnEscape}>
        <a className="tl-header__brand" href={trackerPath('home', lang)} aria-current={page === 'home' ? 'page' : undefined}>
          <img src="/hearthpulse-logo.webp" width={34} height={37} alt="" />
          <span>HearthPulse</span>
        </a>
        <button type="button" className="tl-header__features" popoverTarget={menuId} onClick={toggle}>
          {copy.features}<ChevronDown size={18} aria-hidden="true" />
        </button>
        {copy.links.map(link => <a key={link.label} className="tl-header__link tl-header__page" href={link.href} aria-current={link.href === path ? 'page' : undefined}>{link.label}</a>)}
        {/* A full load: the other language is another document. */}
        <a className="tl-header__lang" href={trackerPath(page, other)} hrefLang={other} lang={other} data-native-navigation>{copy.otherLanguage}</a>
        <a className="tl-header__link" data-viewer="guest" href={SIGN_IN_URL}>{copy.signIn}</a>
        <TrackerProfileLink className="tl-button tl-header__cta" create={copy.profile} mine={copy.mine} />
        <button ref={toggleRef} type="button" className="tl-header__toggle" popoverTarget={menuId} onClick={toggle} aria-label={open ? copy.close : copy.open}>
          {open ? <X size={26} aria-hidden="true" /> : <Menu size={26} aria-hidden="true" />}
        </button>
        <div ref={menuRef} id={menuId} className="tl-menu" popover="auto" data-open={(open && !native) || undefined}>
          <div className="tl-menu__pages">
            {copy.links.map(link => <a key={link.label} href={link.href} onClick={close} aria-current={link.href === path ? 'page' : undefined}>{link.label}</a>)}
          </div>
          <div className="tl-menu__groups">
            {copy.groups.map(group => <Group key={group.title} group={group} lang={lang} path={path} onChoose={close} />)}
          </div>
          <div className="tl-menu__more">
            <a data-viewer="guest" href={SIGN_IN_URL}>{copy.signIn}</a>
            <TrackerProfileLink className="tl-button" create={copy.profile} mine={copy.mine} />
          </div>
        </div>
      </nav>
      <TrackerSections copy={copy.sections} current={section} />
    </header>
  );
}
