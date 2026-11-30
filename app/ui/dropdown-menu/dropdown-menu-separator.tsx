import classNames from 'classnames';
import { Separator } from '../separator/separator';
import { useDropdownMenuVariant } from './dropdown-menu-variant-context';
import { useDropdownMenuSheet } from './dropdown-menu-sheet-context';

export const DropdownMenuSeparator: React.FC = () => {
  const variant = useDropdownMenuVariant();
  const sheet = useDropdownMenuSheet();

  // The sheet sets a submenu apart as a whole, under its label, so the
  // groups within it run on without a line.
  if (sheet?.isInSub) {
    return null;
  }

  return (
    <Separator
      className={classNames(
        'my-1',
        !sheet && variant === 'solid'
        && 'bg-pca-grey-200! dark:bg-pca-grey-700!',
      )}
    />
  );
};
