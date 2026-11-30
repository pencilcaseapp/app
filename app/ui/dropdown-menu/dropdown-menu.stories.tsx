import type { Meta, StoryObj } from '@storybook/react-vite';
import { DropdownMenu } from './dropdown-menu';
import { DropdownMenuTrigger } from './dropdown-menu-trigger';
import { DropdownMenuPortal } from './dropdown-menu-portal';
import { DropdownMenuContent } from './dropdown-menu-content';
import { DropdownMenuItem } from './dropdown-menu-item';
import { MemoryRouter } from 'react-router';
import { action } from 'storybook/actions';
import { DropdownMenuSeparator } from './dropdown-menu-separator';
import { DropdownMenuSub } from './dropdown-menu-sub';
import { DropdownMenuSubContent } from './dropdown-menu-sub-content';
import { DropdownMenuSubTrigger } from './dropdown-menu-sub-trigger';
import { Typography } from '../typography/typography';
import { Avatar } from '../avatar/avatar';
import { Icon } from '../icon/icon';
import { ChoiceTrigger } from '../choice-trigger/choice-trigger';

const meta: Meta<typeof DropdownMenuContent> = {
  title: 'Navigation/DropdownMenu',
  component: DropdownMenuContent,
};

export default meta;
type Story = StoryObj<typeof DropdownMenuContent>;

/**
 * The `DropdownMenuContent` displays a menu to
 * the user — such as a set of actions or links
 * to certain pages — triggered by a button/link.
 * The DropdownMenu component uses its own context
 * to manage the open state of the menu, allowing for
 * a clean exit animation when the menu is closed.
 */
export const BasicExample: Story = {
  render: () => (
    <MemoryRouter>
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger iconTitle="Document Settings" />
          <DropdownMenuPortal>
            <DropdownMenuContent align="end" sheetTitle="Quarterly planning notes">
              <DropdownMenuItem as="button" onClick={action('clicked')}>
                Pin
              </DropdownMenuItem>
              <DropdownMenuItem>
                Share
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem color="danger" as="button">
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>
    </MemoryRouter>
  ),
};

/**
 * Shows the dropdown menu alongside surrounding text content
 * to better visualize the background color and backdrop blur
 * of the `DropdownMenuContent`.
 */
export const WithSurroundingContent: Story = {
  render: () => (
    <MemoryRouter>
      <div className="max-w-lg space-y-4 p-6">
        <Typography variant="heading2">Document settings</Typography>
        <Typography variant="bodySmall">
          Configure sharing, permissions, and other options for this document.
          Use the menu below to access available actions.
        </Typography>
        <div className="flex items-center justify-between rounded-xl bg-pca-grey-100 dark:bg-pca-grey-800 p-4">
          <Typography variant="bodySmall">Actions</Typography>
          <DropdownMenu>
            <DropdownMenuTrigger iconTitle="Document Settings" />
            <DropdownMenuPortal>
              <DropdownMenuContent align="end" sheetTitle="Quarterly planning notes">
                <DropdownMenuItem as="button" onClick={action('clicked')} icon="share">
                  Share
                </DropdownMenuItem>
                <DropdownMenuItem icon="pin">
                  Pin
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem color="danger" as="button" disabled>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenu>
        </div>
        <Typography variant="bodySmall">
          Changes are saved automatically.
          Deleted documents cannot be recovered.
        </Typography>
      </div>
    </MemoryRouter>
  ),
};

/**
 * The `solid` variant swaps the frosted surface for an opaque background and a
 * hairline border, so the menu stays legible over busy or coloured content
 * where the backdrop blur would otherwise show through.
 */
export const SolidVariant: Story = {
  render: () => (
    <MemoryRouter>
      <div className="max-w-lg space-y-4 p-6">
        <Typography variant="heading2">Document settings</Typography>
        <Typography variant="bodySmall">
          Configure sharing, permissions, and other options for this document.
          Use the menu below to access available actions.
        </Typography>
        <div className="flex items-center justify-between rounded-xl bg-pca-grey-100 dark:bg-pca-grey-800 p-4">
          <Typography variant="bodySmall">Actions</Typography>
          <DropdownMenu>
            <DropdownMenuTrigger iconTitle="Document Settings" />
            <DropdownMenuPortal>
              <DropdownMenuContent align="end" variant="solid" sheetTitle="Quarterly planning notes">
                <DropdownMenuItem as="button" onClick={action('clicked')} icon="share">
                  Share
                </DropdownMenuItem>
                <DropdownMenuItem icon="pin">
                  Pin
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem color="danger" as="button">
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPortal>
          </DropdownMenu>
        </div>
        <Typography variant="bodySmall">
          Changes are saved automatically.
          Deleted documents cannot be recovered.
        </Typography>
      </div>
    </MemoryRouter>
  ),
};

export const WithCustomTrigger: Story = {
  render: () => (
    <MemoryRouter>
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Avatar name="Pency Pencil" />
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent align="end" sheetTitle="Quarterly planning notes">
              <DropdownMenuItem as="button" onClick={action('clicked')}>
                Pin
              </DropdownMenuItem>
              <DropdownMenuItem>
                Share
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem color="danger" as="button">
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>
    </MemoryRouter>
  ),
};

/**
 * `trailing` pins content to the right hand side of an item — a check mark for
 * the current choice, a keyboard shortcut, a count. The label keeps the space
 * it does not use.
 */
export const WithTrailingContent: Story = {
  render: () => (
    <MemoryRouter>
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger iconTitle="Access" />
          <DropdownMenuPortal>
            <DropdownMenuContent align="end" sheetTitle="Quarterly planning notes">
              <DropdownMenuItem
                as="button"
                onClick={action('clicked')}
                trailing={<Icon icon="check" className="h-4 w-4" />}
              >
                Can view
              </DropdownMenuItem>
              <DropdownMenuItem as="button" onClick={action('clicked')}>
                Can edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem color="danger" as="button">
                Remove access
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>
    </MemoryRouter>
  ),
};

/**
 * The role beside an invited person is a menu rather than a select: picking
 * one acts straight away, and the list also holds "Remove access", which is a
 * command and could never be an option in a listbox.
 *
 * It opens from the same `ChoiceTrigger` the `Select` uses, so a chooser that
 * acts and a chooser that sets a form value look alike. It stays a dropdown
 * on mobile (`isDropdownOnMobile`) rather than opening a sheet.
 */
export const WithChoiceTrigger: Story = {
  render: () => (
    <MemoryRouter>
      <div className="flex items-center justify-end p-6">
        <DropdownMenu isDropdownOnMobile>
          <DropdownMenuTrigger>
            <ChoiceTrigger aria-label="Access for Sam Okafor">
              Can edit
            </ChoiceTrigger>
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent align="end" variant="solid">
              <DropdownMenuItem as="button" onSelect={action('selected')}>
                Can view
              </DropdownMenuItem>
              <DropdownMenuItem
                as="button"
                onSelect={action('selected')}
                trailing={<Icon icon="check" className="h-4 w-4" />}
              >
                Can edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                as="button"
                color="danger"
                onSelect={action('removed')}
              >
                Remove access
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>
    </MemoryRouter>
  ),
};

/**
 * A `DropdownMenuSubTrigger` opens a `DropdownMenuSubContent` beside the
 * menu, on hover, a click or the right arrow key. The submenu is solid
 * by default and scrolls once it runs out of height.
 */
export const WithSubmenu: Story = {
  render: () => (
    <MemoryRouter>
      <DropdownMenu>
        <DropdownMenuTrigger iconTitle="Item options" />
        <DropdownMenuPortal>
          <DropdownMenuContent align="start" sheetTitle="Quarterly planning notes">
            <DropdownMenuItem as="button" icon="pin">Pin</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger icon="space">
                Move to
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    as="button"
                    icon="space"
                    onClick={action('move')}
                  >
                    Personal
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem as="button" icon="create-space">
                    New folder…
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem as="button" color="danger" icon="trash">
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenu>
    </MemoryRouter>
  ),
};
