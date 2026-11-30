import { SubTrigger } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuSubTriggerProps as RadixDropdownMenuSubTriggerProps } from '@radix-ui/react-dropdown-menu';
import classNames from 'classnames';
import type { FC } from 'react';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';
import { Typography } from '../typography/typography';
import { menuItemClasses } from '../menu-surface/menu-surface';
import type { DropdownMenuVariant } from './dropdown-menu-variant-context';
import { useDropdownMenuVariant } from './dropdown-menu-variant-context';

export type DropdownMenuSubTriggerProps = RadixDropdownMenuSubTriggerProps & {
  icon?: IconName;
};

// Unlike an item's, the hover does not win over the focus: the trigger
// keeps its focus colour while its submenu is open.
const variantClasses: Record<DropdownMenuVariant, string> = {
  glass: 'hover:bg-pca-grey-300/15 dark:hover:bg-pca-grey-800/80 focus:bg-pca-grey-200/40 dark:focus:bg-pca-white/10 data-[state=open]:bg-pca-grey-200/40 dark:data-[state=open]:bg-pca-white/10',
  solid: 'hover:bg-pca-grey-200 dark:hover:bg-pca-grey-700 focus:bg-pca-grey-200 dark:focus:bg-pca-grey-700 data-[state=open]:bg-pca-grey-200 dark:data-[state=open]:bg-pca-grey-700',
};

/** The item that opens a `DropdownMenuSubContent` to its side. */
export const DropdownMenuSubTrigger: FC<DropdownMenuSubTriggerProps> = ({
  children,
  className,
  icon,
  ...radixDropdownMenuSubTriggerProps
}) => {
  const variant = useDropdownMenuVariant();

  return (
    <SubTrigger
      className={classNames(
        menuItemClasses,
        'cursor-pointer text-pca-grey-900 dark:text-pca-white',
        variantClasses[variant],
        className,
      )}
      {...radixDropdownMenuSubTriggerProps}
    >
      {icon && <Icon icon={icon} className="mr-2 size-5 shrink-0" />}
      <Typography
        as="div"
        variant="bodySmall"
        textAlign="left"
        className="grow text-inherit!"
      >
        {children}
      </Typography>
      <Icon
        icon="chevronRight"
        className="ml-2 size-4 shrink-0 text-pca-grey-500"
      />
    </SubTrigger>
  );
};
