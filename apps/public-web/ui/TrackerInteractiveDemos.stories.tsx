import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, userEvent } from 'storybook/test';
import { TrackerOddsDemo, TrackerThemeDemo } from './TrackerInteractiveDemos';
import { TRACKER_COPY_EN } from './trackerLandingEn';
import { TRACKER_COPY_RU } from './trackerLandingRu';
import './tracker-preview.css';
import './tracker-sections.css';
import './tracker-animations.css';

function GraphiteSurface({ maxWidth = 520, children }: { maxWidth?: number; children: ReactNode }) {
  return (
    <div className="arena-app-home" style={{ maxWidth }}>
      <div
        className="tracker-home"
        style={{
          background: '#0e1116',
          borderRadius: 16,
          padding: 16,
        }}
      >
        {children}
      </div>
    </div>
  );
}

const meta = {
  title: 'Home/Tracker Interactive Demos',
  component: TrackerOddsDemo,
  args: {
    label: TRACKER_COPY_RU.battlegrounds.oddsLabel,
    scenarios: TRACKER_COPY_RU.battlegrounds.oddsScenarios,
  },
  decorators: [
    (Story, context) => (
      <GraphiteSurface maxWidth={typeof context.parameters.surfaceMaxWidth === 'number' ? context.parameters.surfaceMaxWidth : 520}>
        <Story />
      </GraphiteSurface>
    ),
  ],
} satisfies Meta<typeof TrackerOddsDemo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Battlegrounds combat odds simulator (RU): switches across lethal risk, favored, and even fight states. */
export const CombatOddsRussian: Story = {
  play: async ({ canvas, canvasElement }) => {
    const group = canvasElement.querySelector<HTMLElement>('.tracker-odds');
    await expect(group?.dataset.scenario).toBe('lethal');
    await expect(canvas.getByText('Летал 48%', { exact: false })).toBeVisible();

    const favored = canvas.getByRole('button', { name: 'Доминация' });
    await userEvent.click(favored);
    await expect(favored).toHaveAttribute('aria-pressed', 'true');
    await expect(group?.dataset.scenario).toBe('favored');
    await expect(canvas.getByText('84%')).toBeVisible();

    const even = canvas.getByRole('button', { name: 'Равный бой' });
    await userEvent.click(even);
    await expect(even).toHaveAttribute('aria-pressed', 'true');
    await expect(group?.dataset.scenario).toBe('even');
    await expect(canvas.getByText('44%')).toBeVisible();
  },
};

/** Battlegrounds combat odds simulator (EN): verifies English scenario copy and tab selection. */
export const CombatOddsEnglish: Story = {
  args: {
    label: TRACKER_COPY_EN.battlegrounds.oddsLabel,
    scenarios: TRACKER_COPY_EN.battlegrounds.oddsScenarios,
  },
  play: async ({ canvas, canvasElement }) => {
    const group = canvasElement.querySelector<HTMLElement>('.tracker-odds');
    await expect(group?.dataset.scenario).toBe('lethal');
    await expect(canvas.getByText('Lethal 48%', { exact: false })).toBeVisible();

    const closeFight = canvas.getByRole('button', { name: 'Close fight' });
    await userEvent.click(closeFight);
    await expect(closeFight).toHaveAttribute('aria-pressed', 'true');
    await expect(group?.dataset.scenario).toBe('even');
    await expect(canvas.getByText('Tie 28%')).toBeVisible();
  },
};

/** Battlegrounds combat odds simulator on a compact 320 px mobile viewport without horizontal overflow. */
export const CombatOddsMobile320: Story = {
  parameters: { surfaceMaxWidth: 288 },
  play: async ({ canvas, canvasElement }) => {
    const surface = canvasElement.querySelector<HTMLElement>('.tracker-home');
    await expect(surface).not.toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Доминация' }));
    await expect(canvas.getByText('84%')).toBeVisible();
    await expect((surface?.clientWidth ?? 999) <= 288).toBe(true);
    await expect((surface?.scrollWidth ?? 999) <= (surface?.clientWidth ?? 0) + 1).toBe(true);
  },
};

/** Live 7-theme overlay palette switcher (RU): previews Graphite, Tavern, Fel, Arcane, and Shadow accents. */
export const ThemeSwitcherRussian: StoryObj = {
  render: () => <TrackerThemeDemo lang="ru" themes={TRACKER_COPY_RU.themes} />,
  play: async ({ canvas, canvasElement }) => {
    const demo = canvasElement.querySelector<HTMLElement>('.tracker-theme-demo');
    await expect(demo?.dataset.previewTheme).toBe('graphite');
    await expect(canvas.getByText('71% винрейт')).toBeVisible();

    for (const [label, id] of [
      ['Таверна', 'tavern'],
      ['Скверна', 'fel'],
      ['Аркана', 'arcane'],
      ['Тьма', 'shadow'],
    ] as const) {
      const btn = canvas.getByRole('button', { name: label });
      await userEvent.click(btn);
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
      await expect(demo?.dataset.previewTheme).toBe(id);
    }
  },
};

/** Live 7-theme overlay palette switcher (EN): verifies English labels and Frost/Ember themes. */
export const ThemeSwitcherEnglish: StoryObj = {
  render: () => <TrackerThemeDemo lang="en" themes={TRACKER_COPY_EN.themes} />,
  play: async ({ canvas, canvasElement }) => {
    const demo = canvasElement.querySelector<HTMLElement>('.tracker-theme-demo');
    await expect(canvas.getByText('71% WR')).toBeVisible();

    const frost = canvas.getByRole('button', { name: 'Frost' });
    await userEvent.click(frost);
    await expect(frost).toHaveAttribute('aria-pressed', 'true');
    await expect(demo?.dataset.previewTheme).toBe('frost');

    const ember = canvas.getByRole('button', { name: 'Ember' });
    await userEvent.click(ember);
    await expect(ember).toHaveAttribute('aria-pressed', 'true');
    await expect(demo?.dataset.previewTheme).toBe('ember');
  },
};

/** Live 7-theme overlay palette switcher inside a compact 320 px mobile column without overflow. */
export const ThemeSwitcherMobile320: StoryObj = {
  parameters: { surfaceMaxWidth: 288 },
  render: () => <TrackerThemeDemo lang="ru" themes={TRACKER_COPY_RU.themes} />,
  play: async ({ canvas, canvasElement }) => {
    const surface = canvasElement.querySelector<HTMLElement>('.tracker-home');
    await expect(surface).not.toBeNull();
    const fel = canvas.getByRole('button', { name: 'Скверна' });
    await userEvent.click(fel);
    await expect(fel).toHaveAttribute('aria-pressed', 'true');
    await expect((surface?.clientWidth ?? 999) <= 288).toBe(true);
    await expect((surface?.scrollWidth ?? 999) <= (surface?.clientWidth ?? 0) + 1).toBe(true);
  },
};
