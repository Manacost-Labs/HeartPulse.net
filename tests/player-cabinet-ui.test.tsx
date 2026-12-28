import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { register } from 'node:module';
import type { AuthUser } from '../src/modules/identity/public';
import type { CabinetState } from '../src/modules/playerStats/public';
import {
  CABINET_MODES_FIXTURE,
  LATEST_GAMES_FIXTURE,
  OVERVIEW_DUOS_ONLY_FIXTURE,
  OVERVIEW_FIXTURE,
} from '../src/modules/playerStats/ui/cabinet/cabinetFixtures';
import { parseCabinetFilters } from '../src/modules/playerStats/model/cabinetRoutes';

// The components import their stylesheets; Node has no loader for them (same stub as account-dashboard-ui).
register('data:text/javascript,export async function load(url, context, next) { return url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context); }');
const { CabinetGameRow, CabinetLayout, CabinetPlaceholder } = await import('../src/modules/playerStats/public');
const { AccountBar } = await import('../src/app/shell/AccountBar');
const { CabinetProvider } = await import('../src/modules/playerStats/ui/cabinet/CabinetContext');
const { CabinetOverviewBody } = await import('../src/modules/playerStats/ui/cabinet/CabinetOverviewPage');

const READER = { id: 7, name: 'Arena_Fan', email: 'arena@example.test' } as unknown as AuthUser;
const LOGIN = '/?login&returnTo=%2Fme%2Fgames%2F';
const shell = (state: CabinetState) => renderToStaticMarkup(
  <CabinetLayout state={state} loginHref={LOGIN} onRetry={() => {}}>
    <p>тело страницы</p>
  </CabinetLayout>,
);

test('the shell renders the page only once the account and its games are known', () => {
  const ready = shell({ status: 'ready', modes: CABINET_MODES_FIXTURE });
  assert.match(ready, /тело страницы/);

  const checking = shell({ status: 'checking' });
  assert.doesNotMatch(checking, /тело страницы/);
  assert.match(checking, /aria-busy="true"/);
  assert.match(checking, /player-cabinet-skeleton/);
});

test('a signed-out visitor is asked to sign in and comes back to the same page', () => {
  const html = shell({ status: 'signed-out' });
  assert.doesNotMatch(html, /тело страницы/);
  assert.match(html, /<h1>Войдите, чтобы увидеть свою статистику<\/h1>/);
  assert.match(html, /href="\/\?login&amp;returnTo=%2Fme%2Fgames%2F"/);
  assert.doesNotMatch(html, />Аккаунт</, 'no account link without an account');
});

test('switched off, without games and after a failure the shell says so itself', () => {
  assert.match(shell({ status: 'off' }), /<h1>Статистика пока недоступна<\/h1>/);
  const empty = shell({ status: 'ready', modes: { battlegrounds: 0, standard: 0, wild: 0, arena: 0 } });
  assert.match(empty, /<h1>Пока игр нет<\/h1>/);
  assert.match(empty, /href="\/download\/"/);
  assert.doesNotMatch(empty, /тело страницы/);
  const failed = shell({ status: 'error' });
  assert.match(failed, /role="alert"/);
  assert.match(failed, />Повторить</);
});

const bar = (pathname: string, user: AuthUser | null, checking = false) => renderToStaticMarkup(
  <AccountBar pathname={pathname} user={user} checking={checking}><button type="button">Поиск</button></AccountBar>);

test('the bar of the player\'s pages marks the current section, sub-pages included', () => {
  const html = bar('/me/battlegrounds/heroes/BG20_HERO_242/', READER);
  assert.match(html, /<nav class="player-cabinet-nav" aria-label="Разделы статистики">/);
  const links = [...html.matchAll(/<a href="(\/me\/[^"]*)"( aria-current="page")?>/g)].map(match => [match[1], Boolean(match[2])]);
  assert.deepEqual(links, [['/me/', false], ['/me/battlegrounds/', true], ['/me/standard/', false], ['/me/wild/', false],
    ['/me/arena/', false], ['/me/games/', false]]);
  assert.equal(html.match(/<nav[\s\S]*?<\/nav>/)?.[0].match(/<small/g), null, 'no event counts: they would mislead');
  assert.match(html, /href="\/\?login"[^>]*>.*Аккаунт/);
  assert.match(html, /data-viewer-state="known"/);
  assert.match(bar('/me/', null, true), /class="account-bar" data-statistics/, 'an unknown viewer is left to the browser\'s memory');
  const guest = bar('/profile/', null);
  assert.match(guest, /data-viewer-state="guest"/);
  assert.doesNotMatch(guest, />Войти</, 'the sign-in page itself offers no second sign-in');
  assert.match(bar('/id/7/', null), /href="\/\?login">Войти</);
});

test('Обзор shows every mode, the trends and the latest games linking to their pages', () => {
  const html = renderToStaticMarkup(
    <CabinetProvider value={{ modes: CABINET_MODES_FIXTURE }}>
      <CabinetOverviewBody overview={OVERVIEW_FIXTURE} filters={parseCabinetFilters('?period=30')} />
    </CabinetProvider>,
  );
  for (const mode of ['battlegrounds', 'standard', 'wild', 'arena']) {
    assert.match(html, new RegExp(`data-mode="${mode}" href="/me/${mode}/\\?period=30"`), `${mode} links to its page with the period`);
  }
  assert.match(html, /Дуо: 28 игр, среднее место 2,21/);
  assert.match(html, /Лучший ранг<\/dt><dd>Легенда №4[\s ]?210/);
  assert.match(html, /Лучший забег<\/dt><dd>9–3</);
  assert.match(html, /Рейтинг Полей сражений/);
  assert.match(html, /Ранг в Стандарте/);
  assert.doesNotMatch(html, /Ранг в Вольном/, 'a line needs at least two points');
  assert.equal(html.match(/class="player-cabinet-game"/g)?.length, LATEST_GAMES_FIXTURE.length);
  assert.match(html, /href="\/me\/games\/0199b2d2-7cc7-7d75-bcea-7d28b628ef01\/"/);
  assert.match(html, /href="\/replay\/Ab3dE5gH9k\/"/);
  assert.match(html, /href="\/me\/games\/\?period=30"[^>]*>Вся история/);
});

test('an Arena run whose games were not uploaded still counts on the Arena card', () => {
  const html = renderToStaticMarkup(
    <CabinetProvider value={{ modes: { battlegrounds: 0, standard: 0, wild: 0, arena: 1 } }}>
      <CabinetOverviewBody overview={{ ...OVERVIEW_DUOS_ONLY_FIXTURE, arena: { ...OVERVIEW_FIXTURE.arena, games: 0, runs: 1 } }} filters={parseCabinetFilters('')} />
    </CabinetProvider>,
  );
  assert.match(html, /data-mode="arena"[\s\S]*?Лучший забег/);
});

test('an account with only Duos games sees its Duos numbers and modes without games say so', () => {
  const html = renderToStaticMarkup(
    <CabinetProvider value={{ modes: { battlegrounds: 28, standard: 0, wild: 4, arena: 0 } }}>
      <CabinetOverviewBody overview={OVERVIEW_DUOS_ONLY_FIXTURE} filters={parseCabinetFilters('')} />
    </CabinetProvider>,
  );
  assert.match(html, /Только дуо/);
  assert.match(html, /Среднее место<\/dt><dd>2,21/);
  assert.match(html, /data-mode="standard"[\s\S]*?Пока нет игр/);
  assert.match(html, /data-mode="wild"[\s\S]*?Нет игр за период/);
  assert.match(html, /<dt>Топ-2<\/dt>/, 'a good Duos finish is the top two of four');
  assert.match(html, /href="\/me\/battlegrounds\/\?duos=1"/, 'the card opens the Duos it shows');
  assert.match(html, /<figcaption>Рейтинг в дуо<\/figcaption>/);
  assert.doesNotMatch(html, /<figcaption>Рейтинг Полей сражений|Ранг в/);
});

test('a game row reads the same for every mode', () => {
  const row = (index: number) => renderToStaticMarkup(<ul><CabinetGameRow game={LATEST_GAMES_FIXTURE[index]} names={OVERVIEW_FIXTURE.cards} /></ul>);
  assert.match(row(0), /Гафф Рунический Тотем[\s\S]*2-е место[\s\S]*6[\s ]?451 \(\+39\)/);
  assert.match(row(1), /Blood DK[\s\S]*Стандарт, против: Spell Mage[\s\S]*Победа[\s\S]*Алмаз 5/);
  assert.match(row(3), /Паладин[\s\S]*Арена, игра 5, против: Разбойник[\s\S]*Поражение/);
  assert.doesNotMatch(row(5), /Легенда|Алмаз/, 'a casual game has no rank');
  assert.doesNotMatch(row(1), /\/replay\//, 'no replay, no link');
});

test('a page another release fills says so and links what exists', () => {
  const html = renderToStaticMarkup(<CabinetPlaceholder title="Арена" links={[{ href: '/me/', label: 'Обзор всех режимов' }]} />);
  assert.match(html, /<h1>Арена<\/h1>/);
  assert.match(html, /Страница скоро появится/);
  assert.match(html, /href="\/me\/"/);
});

test('a mode without a known rating or rank leads with what is known, not with a dash', () => {
  const unknown = { ...OVERVIEW_FIXTURE,
    battlegrounds: { ...OVERVIEW_FIXTURE.battlegrounds, currentRating: null, highestRating: null, ratingChange: null },
    standard: { ...OVERVIEW_FIXTURE.standard, wins: 21, currentRank: null, bestRank: null } };
  const html = renderToStaticMarkup(
    <CabinetProvider value={{ modes: CABINET_MODES_FIXTURE }}>
      <CabinetOverviewBody overview={unknown} filters={parseCabinetFilters('')} />
    </CabinetProvider>,
  );
  assert.match(html, /data-mode="battlegrounds"[\s\S]*?<dl><div><dt>Среднее место</);
  assert.match(html, /data-mode="standard"[\s\S]*?<dl><div><dt>Винрейт<[\s\S]*?<dt>Побед<\/dt><dd>21</);
  assert.doesNotMatch(html, /<dd>—<\/dd>/);
});
