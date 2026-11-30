import { createContext, use } from 'react';

export type DropdownMenuSheet = {
  close: () => void;
  /** Set within a submenu, which the sheet lists in place. */
  isInSub: boolean;
  /** Labels the section of the submenu around it. */
  subLabelId?: string;
};

/*
 * Set below `sm`, where the menu opens as a sheet instead of a dropdown,
 * so each part draws its sheet version. `undefined` in the dropdown.
 */
export const DropdownMenuSheetContext
  = createContext<DropdownMenuSheet | undefined>(undefined);

export const useDropdownMenuSheet = () => use(DropdownMenuSheetContext);
