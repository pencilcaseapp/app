import { Select as BaseSelect } from '@base-ui/react/select';
import classNames from 'classnames';
import { Fragment, useRef, useState } from 'react';
import type {
  ComponentPropsWithoutRef,
  ReactNode,
  Ref,
  RefObject,
} from 'react';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';
import {
  menuItemClasses,
  menuShellClasses,
  menuSurfaceClasses,
  sheetRowClasses,
} from '../menu-surface/menu-surface';
import {
  ResponsiveDialog,
  ResponsiveDialogTrigger,
} from '../responsive-dialog/responsive-dialog';
import { DrawerContent } from '../drawer/drawer-content';
import { DrawerContentInner } from '../drawer/drawer-content-inner';
import { ResponsiveDialogTopbar } from '../responsive-dialog/responsive-dialog-topbar';
import { Separator } from '../separator/separator';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '../sidebar/sidebar';

export type FolderSwitchItem<Value extends string> = {
  value: Value;
  label: string;
  icon: IconName;
  /** How many documents the folder holds. */
  count: number;
};

export type FolderSwitchProps<Value extends string> = {
  /** The folders, a separator drawn between each group. */
  groups: FolderSwitchItem<Value>[][];
  value: Value;
  onValueChange: (value: Value) => void;
  /** The heading of the sheet on mobile. */
  title?: string;
  /** Offers a new folder after the list. */
  onNewFolder?: () => void;
  /** Drawn at the end of the new folder row, like a plan's badge. */
  newFolderTrailing?: ReactNode;
  /**
   * The open folder's own menu, drawn over the trigger in place of its
   * chevrons.
   */
  actionArea?: ReactNode;
  /**
   * The dialogs the switch opens, rendered inside its sheet on mobile so
   * they stack on it. Changing the value closes the sheet.
   */
  children?: ReactNode;
};

/** The select's value of the new folder row, which opens no folder. */
const NEW_FOLDER_VALUE = 'new-folder';
const NEW_FOLDER_LABEL = 'New folder';

const FolderCount = ({ count, className }: {
  count: number;
  className?: string;
}) => (
  <span
    className={classNames(
      'shrink-0 text-xs tabular-nums text-pca-grey-500',
      className,
    )}
  >
    {count}
    <span className="sr-only"> documents</span>
  </span>
);

type FolderSwitchTriggerProps = ComponentPropsWithoutRef<'button'> & {
  item: FolderSwitchItem<string>;
  /** Leaves the chevrons' place to the folder's menu. */
  hasActionArea?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

/** The open folder with its count, the same button on every screen. */
const FolderSwitchTrigger = ({
  item,
  hasActionArea = false,
  className,
  ref,
  ...props
}: FolderSwitchTriggerProps) => (
  <button
    ref={ref}
    type="button"
    title={item.label}
    className={classNames(
      sheetRowClasses,
      'bg-pca-grey-100 dark:bg-pca-grey-800',
      'active:bg-pca-grey-200 data-popup-open:bg-pca-grey-200',
      'dark:active:bg-pca-grey-700 dark:data-popup-open:bg-pca-grey-700',
      'touch-screen:motion-safe:data-popup-open:animate-press',
      hasActionArea && 'pr-12! lg:pr-10!',
      className,
    )}
    {...props}
  >
    <Icon icon={item.icon} className="shrink-0" />
    <span className="min-w-0 flex-1 truncate">{item.label}</span>
    <FolderCount count={item.count} />
    {!hasActionArea && (
      <Icon
        icon="chevronUpDown"
        className="size-5 shrink-0 text-pca-grey-500"
      />
    )}
  </button>
);

/**
 * The marker after a folder in the list: a check on the open one, the
 * count on the others.
 */
const FolderMarker = ({ isCurrent, count }: {
  isCurrent: boolean;
  count: number;
}) => isCurrent
  ? <Icon icon="check" className="size-5 shrink-0" title="Current folder" />
  : <FolderCount count={count} />;

function withSeparators<Value extends string>(
  groups: FolderSwitchItem<Value>[][],
  renderItem: (item: FolderSwitchItem<Value>) => ReactNode,
  separator: ReactNode,
) {
  return groups.map((group, index) => (
    <Fragment key={group.map(item => item.value).join()}>
      {index > 0 && separator}
      {group.map(renderItem)}
    </Fragment>
  ));
}

/**
 * Switches the folder the navigation lists: a select on larger screens
 * and a sheet stacked on the sidebar's own on mobile.
 */
export const FolderSwitch = <Value extends string>(
  props: FolderSwitchProps<Value>,
) => {
  const isMobile = useIsMobile();
  const anchorRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={anchorRef} className="relative">
      {isMobile
        ? <FolderSwitchSheet {...props} />
        : <FolderSwitchSelect {...props} anchorRef={anchorRef} />}
      {props.actionArea && (
        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 max-sm:right-0.5">
          {props.actionArea}
        </div>
      )}
    </div>
  );
};

const selectItemClasses = classNames(
  menuItemClasses,
  'cursor-pointer select-none gap-2 text-sm',
  'text-pca-grey-900 dark:text-pca-white',
  'data-selected:bg-pca-grey-100 dark:data-selected:bg-pca-grey-700/50',
  // Base UI highlights the open folder as soon as the list opens, so
  // only the pointer and the keyboard mark a row.
  'hover:bg-pca-grey-200 dark:hover:bg-pca-grey-700',
  'focus-visible:bg-pca-grey-200',
  'dark:focus-visible:bg-pca-grey-700',
);

const FolderSwitchSelect = <Value extends string>({
  groups,
  value,
  onValueChange,
  onNewFolder,
  newFolderTrailing,
  actionArea,
  children,
  anchorRef,
}: FolderSwitchProps<Value> & {
  /**
   * What the list is placed against: the trigger shrinks while pressed
   * on a touch screen, and Firefox and Safari would move the list along
   * with it.
   */
  anchorRef: RefObject<HTMLDivElement | null>;
}) => {
  const current = groups.flat().find(item => item.value === value);

  return (
    <>
      <BaseSelect.Root<string>
        value={value}
        onValueChange={(next) => {
          if (next === NEW_FOLDER_VALUE) {
            onNewFolder?.();
          }
          else if (next !== null) {
            onValueChange(next as Value);
          }
        }}
      >
        <BaseSelect.Trigger
          aria-label="Folder"
          render={current && (
            <FolderSwitchTrigger item={current} hasActionArea={!!actionArea} />
          )}
        />
        <BaseSelect.Portal>
          <BaseSelect.Positioner
            anchor={anchorRef}
            alignItemWithTrigger={false}
            align="start"
            sideOffset={4}
            className="z-50"
          >
            <BaseSelect.Popup
              className={classNames(
                menuShellClasses,
                menuSurfaceClasses.solid,
                'w-(--anchor-width) origin-top-left outline-0',
                'max-h-(--available-height) overflow-y-auto',
                'data-open:animate-scale-in data-closed:animate-scale-out',
              )}
            >
              <BaseSelect.List
                aria-label="Folders"
                className="flex flex-col gap-0.5"
              >
                {withSeparators(
                  groups,
                  item => (
                    <BaseSelect.Item
                      key={item.value}
                      value={item.value}
                      className={selectItemClasses}
                    >
                      <Icon icon={item.icon} className="size-5 shrink-0" />
                      <BaseSelect.ItemText className="min-w-0 flex-1 truncate">
                        {item.label}
                      </BaseSelect.ItemText>
                      <FolderMarker
                        isCurrent={item.value === value}
                        count={item.count}
                      />
                    </BaseSelect.Item>
                  ),
                  <BaseSelect.Separator className="my-1 h-px shrink-0 bg-pca-grey-200 dark:bg-pca-grey-700" />,
                )}
                {onNewFolder && (
                  <BaseSelect.Item
                    value={NEW_FOLDER_VALUE}
                    className={selectItemClasses}
                  >
                    <Icon icon="create-space" className="size-5 shrink-0" />
                    <BaseSelect.ItemText className="min-w-0 flex-1 truncate">
                      {NEW_FOLDER_LABEL}
                    </BaseSelect.ItemText>
                    {newFolderTrailing}
                  </BaseSelect.Item>
                )}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
      {children}
    </>
  );
};

const FolderSwitchSheet = <Value extends string>({
  groups,
  value,
  onValueChange,
  title = 'Folders',
  onNewFolder,
  newFolderTrailing,
  actionArea,
  children,
}: FolderSwitchProps<Value>) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openValue, setOpenValue] = useState(value);
  const current = groups.flat().find(item => item.value === value);

  // A folder opened from a dialog stacked on the sheet closes it too.
  if (openValue !== value) {
    setOpenValue(value);
    setIsOpen(false);
  }

  return (
    <ResponsiveDialog open={isOpen} onOpenChange={setIsOpen}>
      <ResponsiveDialogTrigger
        render={current && (
          <FolderSwitchTrigger item={current} hasActionArea={!!actionArea} />
        )}
      />
      {/* Only rendered on mobile, where the dialog is a drawer. */}
      <DrawerContent isFullHeight maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}>
        <DrawerContentInner
          gutterClassName="px-3"
          contentClassName="px-3 pt-2 pb-6"
          topArea={(
            <ResponsiveDialogTopbar title={title} className="h-12 pb-0!" />
          )}
        >
          <div className="flex flex-col gap-1.5">
            {withSeparators(
              groups,
              item => (
                <button
                  key={item.value}
                  type="button"
                  aria-current={item.value === value ? 'true' : undefined}
                  onClick={() => {
                    onValueChange(item.value);
                    setIsOpen(false);
                  }}
                  className={classNames(
                    sheetRowClasses,
                    'pr-4!',
                    'aria-[current]:bg-pca-grey-100',
                    'dark:aria-[current]:bg-pca-grey-800',
                  )}
                >
                  <Icon icon={item.icon} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <FolderMarker
                    isCurrent={item.value === value}
                    count={item.count}
                  />
                </button>
              ),
              <Separator className="my-1" />,
            )}
            {onNewFolder && (
              <button
                type="button"
                onClick={onNewFolder}
                className={classNames(sheetRowClasses, 'pr-4!')}
              >
                <Icon icon="create-space" className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  {NEW_FOLDER_LABEL}
                </span>
                {newFolderTrailing}
              </button>
            )}
          </div>
        </DrawerContentInner>
      </DrawerContent>
      {children}
    </ResponsiveDialog>
  );
};
