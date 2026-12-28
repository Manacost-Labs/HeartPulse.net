import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { TrackerFilm } from './TrackerFilm';
import { TrackerReplayDemo } from './TrackerReplayDemo';
import { TrackerScene } from './TrackerScene';
import { TRACKER_COPY } from './trackerLandingCopy';
import '@/src/app/shell/graphite-heading.css';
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

/** The first screen: a question, the overlay's answer to it, and a switch that takes the overlay off the table. */
export const Film: Story = {
  render: () => (
    <div className="tl"><section className="tl-band tl-band--hero">
      <TrackerFilm film="home" lang="ru" copy={ru.film} title={<><h1>{ru.title}</h1><p className="tl-lead">{ru.lead}</p></>}>
        <p className="tl-launch">{ru.launch}</p>
      </TrackerFilm>
    </section></div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const question = canvas.getByRole('button', { name: 'Кто выиграет этот бой?' });
    await userEvent.click(question);
    await expect(question).toHaveAttribute('aria-pressed', 'true');
    await expect(canvasElement.querySelector('.tf-title')).toHaveAttribute('data-shown', 'false');
    const world = '.tf-layer[data-shown="true"] .ts-world';
    await waitFor(() => expect(canvasElement.querySelector(world)).toHaveAttribute('data-overlay', 'on'));
    await userEvent.click(canvas.getByRole('switch', { name: 'Оверлей' }));
    await expect(canvasElement.querySelector(world)).toHaveAttribute('data-overlay', 'off');
  },
};

/** The poster of the 3D player; the player itself is served by the site and is absent here. */
export const ReplayPoster: Story = {
  render: () => <TrackerReplayDemo lang="ru" copy={ru.replay.demo} />,
};
