import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { Icon } from '../icon/icon';
import {
  ResponsiveMenu,
  ResponsiveMenuItem,
  ResponsiveMenuSeparator,
  ResponsiveMenuSub,
} from './responsive-menu';

/**
 * A menu of actions: a dropdown on larger screens and a sheet below `sm`
 * (resize the viewport to see it). A `ResponsiveMenuSub` opens a second
 * level beside the dropdown, while the sheet lists its items in place,
 * under its label.
 */
const meta: Meta<typeof ResponsiveMenu> = {
  title: 'Navigation/ResponsiveMenu',
  component: ResponsiveMenu,
};

export default meta;
type Story = StoryObj<typeof ResponsiveMenu>;

export const WithSubmenu: Story = {
  render: () => (
    <div className="w-62.5 p-3">
      <ResponsiveMenu title="Quarterly planning notes" iconTitle="Item options">
        <ResponsiveMenuItem icon="pin" onSelect={action('pin')}>
          Pin
        </ResponsiveMenuItem>
        <ResponsiveMenuSub icon="space" label="Move to">
          <ResponsiveMenuItem icon="space" onSelect={action('move')}>
            Kundenprojekte 2026: Angebote, Verträge und Rechnungen
          </ResponsiveMenuItem>
          <ResponsiveMenuSeparator />
          <ResponsiveMenuItem
            icon="create-space"
            onSelect={action('new folder')}
          >
            New folder…
          </ResponsiveMenuItem>
        </ResponsiveMenuSub>
        <ResponsiveMenuSeparator />
        <ResponsiveMenuItem
          icon="trash"
          color="danger"
          onSelect={action('delete')}
        >
          Delete
        </ResponsiveMenuItem>
      </ResponsiveMenu>
    </div>
  ),
};

/** The item the document is already in carries a check mark. */
export const WithCurrentItem: Story = {
  render: () => (
    <div className="w-62.5 p-3">
      <ResponsiveMenu title="Grocery list" iconTitle="Item options">
        <ResponsiveMenuItem icon="pin">Pin</ResponsiveMenuItem>
        <ResponsiveMenuSub icon="space" label="Move to">
          <ResponsiveMenuItem
            icon="space"
            trailing={<Icon icon="check" className="size-4" title="Current" />}
          >
            Personal
          </ResponsiveMenuItem>
          <ResponsiveMenuItem icon="space">Work</ResponsiveMenuItem>
          <ResponsiveMenuSeparator />
          <ResponsiveMenuItem icon="create-space">New folder…</ResponsiveMenuItem>
        </ResponsiveMenuSub>
        <ResponsiveMenuSeparator />
        <ResponsiveMenuItem icon="trash" color="danger">Delete</ResponsiveMenuItem>
      </ResponsiveMenu>
    </div>
  ),
};
