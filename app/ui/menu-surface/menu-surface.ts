/**
 * The surface shared by the floating menus: the frosted one the app uses by
 * default, and a solid one for menus that open over busy or coloured content,
 * where the blur lets the page read through.
 *
 * Only the surface itself lives here. The exit swap to an opaque background
 * and the item states stay with each menu, because Radix and Base UI spell
 * those states with different data attributes.
 */
export type MenuSurfaceVariant = 'glass' | 'solid';

export const menuSurfaceClasses: Record<MenuSurfaceVariant, string> = {
  glass: 'glass-surface glass-border',
  solid: 'bg-pca-white dark:bg-pca-grey-800 border border-pca-grey-200 dark:border-pca-grey-700',
};

/**
 * The shell of a floating menu and the layout of one of its items, shared for
 * the same reason as the surface above: the state classes differ per menu,
 * the box does not.
 */
export const menuShellClasses
  = 'flex flex-col min-w-64 p-1.5 gap-0.5 rounded-2xl shadow-glass dark:shadow-glass-dark';

export const menuItemClasses
  = 'relative w-full inline-flex items-center rounded-[10px] transition-colors focus:outline-hidden px-2.5 py-1.5 duration-150 group';

/**
 * A row of a menu that opens as a sheet on mobile, where a row has to be
 * a comfortable tap target rather than a compact menu item.
 */
export const sheetRowClasses = [
  'flex w-full min-w-0 items-center gap-2 h-12 lg:h-10 pl-3 lg:pl-2 pr-2',
  'rounded-xl cursor-pointer text-left text-sm',
  'text-pca-grey-900 dark:text-pca-white',
  'transition-[background-color,scale] duration-150 ease-out',
  'motion-reduce:transition-none active:scale-[0.98]',
  'hover:bg-pca-grey-100 dark:hover:bg-pca-grey-800',
  'focus-visible:outline-none focus-visible:bg-pca-grey-200',
  'dark:focus-visible:bg-pca-grey-800',
];
