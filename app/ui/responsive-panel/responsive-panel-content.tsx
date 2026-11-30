import { Drawer as BaseDrawer } from '@base-ui/react/drawer';
import classNames from 'classnames';
import type { FC, PropsWithChildren, ReactNode } from 'react';
import { useRef } from 'react';
import { useScrollEdgeFade } from '~/hooks/use-scroll-edge-fade';
import { Button } from '~/ui/button/button';
import { DrawerContent } from '~/ui/drawer/drawer-content';
import { DrawerContentInner } from '~/ui/drawer/drawer-content-inner';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { Typography } from '~/ui/typography/typography';
import { useIsPanelDrawer } from './responsive-panel';

export type ResponsivePanelContentProps = {
  title: string;
  /** Pinned below the scrollable content in both variants. */
  footerArea?: ReactNode;
  /** Drawer only: the height the footer area reserves. */
  reservedFooterHeight?: number;
  /** Drawer only: the height the sheet may grow to. */
  maxHeight?: string;
  /** Dropdown only. */
  className?: string;
} & PropsWithChildren;

/*
 * The popup of the active `ResponsivePanel` variant, with the title above
 * the scrollable content and the footer pinned below it. Both variants cap
 * their own height — the drawer through `maxHeight`, the dropdown through
 * the height Radix leaves between the trigger and the viewport edge — so
 * only the content in between ever scrolls, dissolving into the title and
 * the footer on whichever side still has something behind it.
 */
export const ResponsivePanelContent: FC<ResponsivePanelContentProps> = ({
  children,
  title,
  footerArea,
  reservedFooterHeight,
  maxHeight,
  className,
}) => {
  const isDrawer = useIsPanelDrawer();

  if (isDrawer) {
    return (
      <DrawerContent
        maxHeight={maxHeight}
        /*
         * The panel opens from the page chrome, which renders inside the
         * sidebar's drawer root, so Base UI counts this drawer as nested
         * and leaves the backdrop to the drawer behind it. That one is
         * closed whenever the panel can be reached, so there is no
         * backdrop to inherit and this drawer draws its own.
         */
        drawerBackdropProps={{ forceRender: true }}
      >
        <DrawerContentInner
          topArea={<PanelTitle title={title} />}
          footerArea={footerArea}
          reservedFooterHeight={reservedFooterHeight}
          // The footer area already holds 10px above its button, so the
          // content stops 2px short of it for the same 12px the dropdown
          // variant puts there.
          contentClassName="px-4 pt-4 pb-0.5"
        >
          <div className="flex flex-col gap-4">
            {children}
          </div>
        </DrawerContentInner>
      </DrawerContent>
    );
  }

  return (
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        collisionPadding={12}
        sheetTitle={title}
        /*
         * A non-modal Radix menu dismisses on any focus landing outside
         * it, and the editor takes the focus back on its own: the
         * auto-focus plugin does when the synced document turns out to
         * be empty, and Lexical's reconciler does whenever it re-applies
         * a selection while something else holds the focus. Either lands
         * a moment after the panel opened and took it away, which read
         * as the panel opening and closing again by itself. The panel is
         * closed on purpose instead — the trigger, a click outside or
         * Escape — so focus alone never takes it away, which is what the
         * modal variant of the same menu does.
         */
        onFocusOutside={event => event.preventDefault()}
        className={classNames(
          // The menu's own `gap-0.5` wins over a plain `gap-0`, and the
          // panel spaces its parts itself.
          'max-h-(--radix-dropdown-menu-content-available-height) gap-0! p-3',
          className,
        )}
      >
        <PanelTitle title={title} />
        <PanelScrollArea fadeBottom={footerArea !== undefined}>
          {children}
        </PanelScrollArea>
        {footerArea && <div className="shrink-0 pt-3">{footerArea}</div>}
      </DropdownMenuContent>
    </DropdownMenuPortal>
  );
};

/*
 * The scrollable middle of the dropdown variant, which dissolves into the
 * title above and the footer below it the same way the drawer does. It
 * holds the ref itself because the menu mounts its content only once it
 * opens, and the fade has to start with the element there.
 */
const PanelScrollArea: FC<PropsWithChildren<{ fadeBottom: boolean }>> = ({
  children,
  fadeBottom,
}) => {
  const contentRef = useRef<HTMLDivElement>(null);

  useScrollEdgeFade(contentRef, { top: true, bottom: fadeBottom });

  return (
    // The negative inset keeps focus rings inside the scroll area from
    // being clipped by its own overflow.
    <div
      ref={contentRef}
      className="scroll-edge-fade -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-1"
    >
      {children}
    </div>
  );
};

/*
 * The drawer needs a `Drawer.Title` for its accessible name and a close
 * button, since a sheet has no trigger to click a second time. The
 * dropdown is labelled by its trigger and closes on the next click
 * outside, so it only shows the heading.
 */
const PanelTitle: FC<{ title: string }> = ({ title }) => {
  const isDrawer = useIsPanelDrawer();

  if (!isDrawer) {
    return (
      <Typography
        variant="bodySmall"
        fontWeight="semibold"
        as="h2"
        className="shrink-0 px-1 pb-3"
      >
        {title}
      </Typography>
    );
  }

  return (
    <div className="flex h-12 items-center gap-2">
      <div aria-hidden className="w-8 shrink-0" />
      <BaseDrawer.Title
        render={(
          <Typography
            variant="bodySmall"
            fontWeight="semibold"
            as="h2"
            textAlign="center"
            className="min-w-0 flex-1 truncate"
          />
        )}
      >
        {title}
      </BaseDrawer.Title>
      <BaseDrawer.Close
        render={(
          <Button
            type="button"
            icon="close"
            iconTitle="Close"
            colorLight="transparent"
            className="h-8! w-8! shrink-0 lg:h-8! lg:w-8!"
          />
        )}
      />
    </div>
  );
};
