import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { TrackerHeader } from './TrackerHeader';
import { HOME_PANELS, TrackerPanels } from './TrackerPanels';
import { TrackerSections } from './TrackerSections';
import { TrackerWindow } from './TrackerWindow';
import { FEATURES_COPY } from './trackerFeaturesCopy';
import { menuCopy } from './trackerMenuCopy';
import { sectionsCopy } from './trackerSectionsCopy';
import '@/src/app/shell/graphite-heading.css';
import './tracker-landing.css';
import './tracker-menu.css';

const meta = {
  title: 'Home/Tracker Menu',
  component: TrackerHeader,
  args: { lang: 'ru', page: 'home', copy: menuCopy('ru', 'home') },
  parameters: { layout: 'fullscreen' },
  decorators: [Story => (
    <div className="arena-app-home"><div className="tracker-home"><div className="tl" id="tracker-ru"><section className="tl-band tl-band--hero" style={{ minHeight: 720 }}><Story /></section></div></div></div>
  )],
} satisfies Meta<typeof TrackerHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Pointing at a feature shows the part of the table it lives on. */
export const OpenMenu: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Возможности' }));
    await userEvent.hover(await canvas.findByRole('link', { name: 'Стол соперника' }));
    await waitFor(() => expect(canvasElement.querySelector('.tl-menu__layer[data-shown="true"] [data-piece="table"]')).toHaveAttribute('data-shown', 'true'));
  },
};

/** The window of the program: one picture and the list of its pages. */
export const ProgramWindow: Story = {
  render: () => <TrackerWindow lang="ru" copy={FEATURES_COPY.ru.window} />,
  play: async ({ canvas, canvasElement }) => {
    const history = canvas.getByRole('button', { name: 'История' });
    await userEvent.click(history);
    await expect(history).toHaveAttribute('aria-pressed', 'true');
    await expect(canvasElement.querySelectorAll('.tl-window__stage picture[data-shown="true"]')).toHaveLength(1);
  },
};

/** Panels that open only at their moment, in four columns that a phone scrolls sideways. */
export const Panels: Story = {
  render: () => <TrackerPanels lang="ru" copy={FEATURES_COPY.ru.panels} columns={HOME_PANELS} />,
};

/** The row of sections under the bar: a narrow screen brings the one being read into view. */
export const Sections: Story = {
  render: () => (
    <header className="tl-header" data-reading style={{ width: 390, height: 48 }}>
      <TrackerSections copy={sectionsCopy('ru', 'home')} current="tracker-platforms-ru" />
    </header>
  ),
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { current: 'location' });
    await expect(current).toHaveTextContent('Системы');
    const row = canvas.getByRole('navigation', { name: 'Разделы страницы' });
    await waitFor(() => expect(current.getBoundingClientRect().right).toBeLessThanOrEqual(row.getBoundingClientRect().right));
  },
};
