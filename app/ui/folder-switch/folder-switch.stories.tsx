import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Icon } from '../icon/icon';
import { FolderSwitch } from './folder-switch';
import type { FolderSwitchItem } from './folder-switch';

/**
 * Switches the folder the navigation lists, with how many documents each
 * holds. A Base UI select on larger screens, and a sheet that stacks on
 * the sidebar's own below `sm` (resize the viewport to see it).
 */
const meta: Meta<typeof FolderSwitch> = {
  title: 'Navigation/FolderSwitch',
  component: FolderSwitch,
};

export default meta;
type Story = StoryObj<typeof FolderSwitch<string>>;

const groups: FolderSwitchItem<string>[][] = [
  [
    { value: 'all', label: 'All Docs', icon: 'space', count: 46 },
    { value: 'shared', label: 'Shared with you', icon: 'users', count: 6 },
    { value: 'deleted', label: 'Deleted', icon: 'trash', count: 2 },
  ],
  [
    { value: 'clients', label: 'Clients', icon: 'space', count: 0 },
    {
      value: 'household',
      label: 'Household',
      icon: 'shared-space',
      count: 3,
    },
    { value: 'private', label: 'Private', icon: 'space', count: 0 },
  ],
];

export const BasicExample: Story = {
  render: () => {
    // eslint-disable-next-line @eslint-react/rules-of-hooks
    const [value, setValue] = useState('all');

    return (
      <div className="w-62.5 p-3">
        <FolderSwitch groups={groups} value={value} onValueChange={setValue} />
      </div>
    );
  },
};

/** With the row that opens the dialog for a new folder. */
export const WithNewFolder: Story = {
  render: () => {
    // eslint-disable-next-line @eslint-react/rules-of-hooks
    const [value, setValue] = useState('all');

    return (
      <div className="w-62.5 p-3">
        <FolderSwitch
          groups={groups}
          value={value}
          onValueChange={setValue}
          onNewFolder={() => undefined}
        />
      </div>
    );
  },
};

/**
 * A folder of the user's own opens its menu from the trigger, in place of
 * the chevrons.
 */
export const WithFolderMenu: Story = {
  render: () => {
    // eslint-disable-next-line @eslint-react/rules-of-hooks
    const [value, setValue] = useState('clients');
    const isOwnFolder = value === 'clients' || value === 'private';

    return (
      <div className="w-62.5 p-3">
        <FolderSwitch
          groups={groups}
          value={value}
          onValueChange={setValue}
          onNewFolder={() => undefined}
          actionArea={isOwnFolder && (
            <button
              type="button"
              aria-label="Folder options"
              className="flex size-8 items-center justify-center rounded-[10px] text-pca-grey-500 hover:bg-pca-grey-200 dark:hover:bg-pca-grey-700"
            >
              <Icon icon="horizontalDots" className="size-5" />
            </button>
          )}
        />
      </div>
    );
  },
};
