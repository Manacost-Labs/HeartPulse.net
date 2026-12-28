import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { TrackerScene } from './TrackerScene';
import { TRACKER_COPY } from './trackerLandingCopy';
import '../../../src/app/shell/graphite-heading.css';
import './tracker-landing.css';

const { ru, en } = TRACKER_COPY;

const meta = {
  title: 'Home/Tracker Scenes',
  component: TrackerScene,
  args: { scene: 'match', lang: 'ru', copy: ru.match.scene, stops: ru.match.stops },
  parameters: { layout: 'fullscreen' },
  decorators: [Story => (
    <div className="arena-app-home"><div className="tracker-home" style={{ background: '#22130c', paddingBottom: 24 }}><Story /></div></div>
  )],
} satisfies Meta<typeof TrackerScene>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A press moves the camera to a part of the overlay; a second press returns the whole table. */
export const Match: Story = {
  play: async ({ canvas, canvasElement }) => {
    const hand = canvas.getByRole('button', { name: 'Рука соперника' });
    await userEvent.click(hand);
    await expect(hand).toHaveAttribute('aria-pressed', 'true');
    await expect(canvasElement.querySelector('.ts')).not.toHaveAttribute('data-touring');
    await userEvent.click(hand);
    await expect(hand).toHaveAttribute('aria-pressed', 'false');
  },
};

/** The hero pick has a table of its own, and the enemy warband opens only at its stop. */
export const BattlegroundsEnglish: Story = {
  args: { scene: 'battlegrounds', lang: 'en', copy: en.battlegrounds.scene, stops: en.battlegrounds.stops },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Hero pick' }));
    await expect(canvasElement.querySelector('[data-piece="hero-1"]')).toHaveAttribute('data-shown', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Enemy warband' }));
    await expect(canvasElement.querySelector('[data-piece="table"]')).toHaveAttribute('data-shown', 'true');
  },
};

/** The first screen: no stops, a switch that takes the overlay off the table. */
export const MulliganHero: Story = {
  args: { scene: 'mulligan', copy: ru.hero.scene, stops: undefined, hero: true },
  play: async ({ canvas, canvasElement }) => {
    const toggle = canvas.getByRole('switch', { name: 'Оверлей' });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(canvasElement.querySelector('.ts-world')).toHaveAttribute('data-overlay', 'off');
  },
};

/** The poster of the 3D player; the player itself is served by the site and is absent here. */
export const ReplayPoster: Story = {
  render: () => <TrackerReplayDemo lang="ru" copy={ru.replay.demo} />,
};
