import {
  href,
  Link,
  matchPath,
  NavLink,
  Outlet,
  useFetchers,
  useLocation,
  useSearchParams,
  useSubmit,
} from 'react-router';
import { useAuthenticityToken } from 'remix-utils/csrf/react';
import {
  DocumentTitleProvider,
  useActiveDocumentTitle,
} from '~/contexts/document-title';
import { SocketClientProvider } from '~/contexts/socket-client';
import { DocumentListEmpty } from '~/ui/document-list-empty/document-list-empty';
import { DocumentItem } from '~/ui/document-item/document-item';
import { Icon } from '~/ui/icon/icon';
import { NavigationItem } from '~/ui/navigation-item/navigation-item';
import { Separator } from '~/ui/separator/separator';
import { SidebarProvider } from '~/ui/sidebar-context/sidebar-provider';
import { Sidebar } from '~/ui/sidebar/sidebar';
import { ToastAction } from '~/ui/toast/toast-action';
import {
  scrollSidebarToTop,
  SidebarStickyHeader,
} from '~/ui/sidebar/sidebar-sticky-header';
import type { Route } from './+types/editor';
import { optionalUserSessionContext } from '~/contexts/user-session';
import {
  getDocumentNavigation,
  hasReachedDocumentLimit,
  type DocumentNavigation,
  type NavigationFolder,
} from '~/services/document';
import { useSidebarContext } from '~/ui/sidebar-context/use-sidebar-context';
import { useStableOrder } from '~/hooks/use-stable-order';
import { useLiveTitles } from '~/hooks/use-live-titles';
import {
  EditedDocumentProvider,
  useEditedDocument,
} from '~/contexts/edited-document';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { DocumentRowMenu } from '~/components/document-row-menu/document-row-menu';
import { RestoreDocumentMenu } from '~/components/restore-document-menu/restore-document-menu';
import { SidebarUpgrade } from '~/components/sidebar-upgrade/sidebar-upgrade';
import { DocumentLimitDialog } from '~/components/document-limit-dialog/document-limit-dialog';
import { FREE_DOCUMENT_LIMIT } from '~/constants/subscription';
import {
  folderCopies,
  type DocumentFolder,
  type DocumentShareState,
} from '~/constants/document';
import { CreateFolderDialog } from '~/components/create-folder-dialog/create-folder-dialog';
import { FolderMenu } from '~/components/folder-menu/folder-menu';
import { RENAME_FOLDER_FETCHER_PREFIX } from '~/components/rename-folder-dialog/rename-folder-dialog';
import { FolderSwitch, type FolderSwitchItem } from '~/ui/folder-switch/folder-switch';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { isNativeAppRequest } from '~/utils/native-app';
import { readUserPrefs, storeUserPrefs } from '~/utils/user-prefs-cookie';
import {
  getFolderSearchParam,
  isDocumentFolder,
  shortenFolderName,
} from '~/utils/document-folder';
import { useCloseToast, useEmitToast } from '~/hooks/use-toast';
import {
  keepFolderMiddleware,
  openFolderMiddleware,
} from '~/middleware/folder';
import { SearchParamNavigation } from '~/constants/search-params';

export const middleware: Route.MiddlewareFunction[] = [
  openFolderMiddleware,
];

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  keepFolderMiddleware,
];

export const handle = {
  bodyClassName: 'w-full',
};

/**
 * What the navigation marks a document as. Anyone with the link can open
 * it whether or not people were invited as well, so the link wins over
 * the invites.
 */
function getShareState(
  document: { linkShared?: boolean; inviteShared?: boolean },
): DocumentShareState {
  if (document.linkShared) {
    return 'link';
  }

  if (document.inviteShared) {
    return 'invite';
  }

  return 'private';
}

const EMPTY_NAVIGATION: DocumentNavigation = {
  folder: 'all',
  documents: [],
  ownedCount: 0,
  counts: { all: 0, shared: 0, deleted: 0 },
  folders: [],
};

export async function loader({ context, request }: Route.LoaderArgs) {
  const user = context.get(optionalUserSessionContext);
  const prefs = await readUserPrefs(request);
  const { sidebarOpen } = prefs;
  // The URL names the folder of this tab, the cookie the one last picked
  // in any tab.
  const requestedFolder = getFolderSearchParam(request.url) ?? prefs.folder;
  // The navigation also lists the documents shared with the user, which
  // none of their free allowance is spent on, so the usage meter counts
  // the ones they created themselves instead of the entries.
  const {
    folder,
    documents,
    ownedCount: ownedDocumentCount,
    counts,
    folders,
  } = user
    ? await getDocumentNavigation(user.id, requestedFolder)
    : EMPTY_NAVIGATION;
  const navigation = documents.map(doc => ({
    id: doc.id,
    label: doc.title ?? 'Untitled',
    to: href('/doc/:id', { id: doc.id }),
    shareState: getShareState(doc),
    isOwner: doc.userId === user?.id,
    folderId: doc.userId === user?.id ? doc.folderId ?? null : null,
    pinnedAt: doc.pinnedAt ?? null,
  }));

  return {
    user,
    sidebarOpen,
    folder,
    folderCounts: counts,
    folders,
    navigation,
    ownedDocumentCount,
    documentLimitReached: user
      ? hasReachedDocumentLimit(user, ownedDocumentCount)
      : false,
    isNativeApp: isNativeAppRequest(request),
  };
}

export default function LayoutEditor({
  loaderData: {
    user,
    sidebarOpen,
    folder,
    folderCounts,
    folders,
    navigation,
    ownedDocumentCount,
    documentLimitReached,
    isNativeApp,
  },
}: Route.ComponentProps) {
  return (
    <DocumentTitleProvider>
      <EditedDocumentProvider>
        <LeavingDocumentProvider>
          <SocketClientProvider>
            <SidebarProvider
              defaultDesktopOpen={sidebarOpen}
              onDesktopOpenChange={
                isOpen => storeUserPrefs({ sidebarOpen: isOpen })
              }
            >
              {user
                ? (
                    <EditorSidebar
                      folder={folder}
                      folderCounts={folderCounts}
                      folders={folders}
                      navigation={navigation}
                      ownedDocumentCount={ownedDocumentCount}
                      documentLimitReached={documentLimitReached}
                      showUpgrade={!user.hasSubscription}
                      isNativeApp={isNativeApp}
                    >
                      <Outlet />
                    </EditorSidebar>
                  )
                : <Outlet />}
            </SidebarProvider>
          </SocketClientProvider>
        </LeavingDocumentProvider>
      </EditedDocumentProvider>
    </DocumentTitleProvider>
  );
};

type NavigationItemData = {
  id: string;
  label: string;
  to: string;
  shareState: DocumentShareState;
  isOwner: boolean;
  /** The user's folder it is filed in, never set for a shared document. */
  folderId: string | null;
  pinnedAt: Date | null;
};

export interface EditorSidebarProps extends PropsWithChildren {
  /**
   * The folder the loader listed `navigation` for, one of the fixed ones
   * or the id of one of `folders`.
   */
  folder: string;
  folderCounts: Record<DocumentFolder, number>;
  /** The user's own folders. */
  folders: NavigationFolder[];
  navigation: NavigationItemData[];
  /** Documents the user created themselves, what the meter shows. */
  ownedDocumentCount: number;
  /** "Create Doc" opens the upgrade dialog instead of `/new`. */
  documentLimitReached: boolean;
  showUpgrade?: boolean;
  /** The native apps sell nothing: no meter and no offer. */
  isNativeApp?: boolean;
}

const getNavigationKey = (item: NavigationItemData) => item.to;
const PIN_FETCHER_PREFIX = 'pin:';
const MOVE_FETCHER_PREFIX = 'move:';
const getItemId = (item: { id: string }) => item.id;
const getItemLabel = (item: { label: string }) => item.label;

const FOLDER_LABELS: Record<DocumentFolder, string> = {
  all: 'All Docs',
  shared: 'Shared with you',
  deleted: 'Deleted',
};

const EMPTY_FOLDER_COPIES: Record<DocumentFolder, string> = {
  all: 'No documents',
  shared: 'No shared documents',
  deleted: 'No deleted documents',
};

function EditorSidebar({
  folder,
  folderCounts,
  folders,
  navigation,
  ownedDocumentCount,
  documentLimitReached,
  showUpgrade,
  isNativeApp,
  children,
}: EditorSidebarProps) {
  const location = useLocation();
  const isMobile = useIsMobile();
  const [, setSearchParams] = useSearchParams();
  const submit = useSubmit();
  const fetchers = useFetchers();
  const emitToast = useEmitToast();
  const closeToast = useCloseToast();
  const csrfToken = useAuthenticityToken();
  const listRef = useRef<HTMLUListElement>(null);
  // The row a pin or unpin moved, whose new menu trigger takes the focus
  // its old one had.
  const focusAfterMoveRef = useRef<string>(undefined);
  const activeDocument = useActiveDocumentTitle();
  const { closeOnNavigate } = useSidebarContext();
  const { editedDocumentId } = useEditedDocument();
  // The row being deleted stays until its delete sheet is gone: the sheet
  // lives in the row's menu, and goes when the row does.
  const [deletingItem, setDeletingItem] = useState<NavigationItemData>();
  // A document is in its new folder the moment it is moved, ahead of the
  // action and the navigation it reloads, and leaves the folder it was
  // listed in. Taking it out of its folder posts an empty folder. A move
  // that fails ends without a new folder, which puts the row back.
  const movedFolderIds = new Map<string, string | null>();
  fetchers.forEach((fetcher) => {
    const folderId = fetcher.formData?.get('folderId');

    if (
      fetcher.key.startsWith(MOVE_FETCHER_PREFIX)
      && typeof folderId === 'string'
    ) {
      movedFolderIds.set(
        fetcher.key.slice(MOVE_FETCHER_PREFIX.length),
        folderId || null,
      );
    }
  });
  // The rows moved out of the open folder, as they were listed, in their
  // new folder. Once the move is stored the navigation no longer lists
  // them, so an Undo brings the row back from here.
  const [movedItems, setMovedItems] = useState(
    () => new Map<string, { item: NavigationItemData; index: number }>(),
  );
  // Joined to a string, which stays the same from render to render and so
  // keeps the list below from being rebuilt on each one.
  const returningIds = [...movedFolderIds.keys()]
    .filter(id => movedItems.has(id)
      && !navigation.some(item => item.id === id))
    .join(',');
  const listedNavigation = useMemo(() => {
    const listed = [...navigation];

    returningIds.split(',').filter(Boolean).forEach((id) => {
      const { item, index } = movedItems.get(id)!;
      listed.splice(Math.min(index, listed.length), 0, item);
    });

    return deletingItem && !listed.some(item => item.id === deletingItem.id)
      ? [...listed, deletingItem]
      : listed;
  }, [navigation, deletingItem, returningIds, movedItems]);
  const [stableNavigation, moveToTop] = useStableOrder(
    listedNavigation,
    getNavigationKey,
  );
  // The editor's title for a document runs ahead of the one the loader
  // lists until the live server has stored it, so the list keeps showing
  // the editor's until then — for the open document and the one just left.
  const liveTitles = useLiveTitles(
    navigation,
    getItemId,
    getItemLabel,
    activeDocument,
  );
  // The switch shows the picked folder straight away and keeps showing
  // it until the loader lists that folder. The revalidation settles a
  // moment before its data renders, so it cannot be the signal.
  const [pendingFolder, setPendingFolder] = useState<string>();
  if (pendingFolder === folder) {
    setPendingFolder(undefined);
  }
  const isSwitchingFolder = pendingFolder !== undefined;
  const getFolderId = (item: NavigationItemData) =>
    movedFolderIds.has(item.id)
      ? movedFolderIds.get(item.id)!
      : item.folderId;
  const shownNavigation = isDocumentFolder(folder)
    ? stableNavigation
    : stableNavigation.filter(item => getFolderId(item) === folder);
  // A row moves the moment it is pinned or unpinned, ahead of the action
  // and the navigation it reloads. A pin still on its way is the newest.
  const pinnedTimes = new Map(shownNavigation.map(item => [
    item.id,
    item.pinnedAt?.getTime() ?? null,
  ]));
  fetchers.forEach((fetcher) => {
    const pinned = fetcher.formData?.get('pinned');

    if (fetcher.key.startsWith(PIN_FETCHER_PREFIX) && pinned) {
      const id = fetcher.key.slice(PIN_FETCHER_PREFIX.length);
      pinnedTimes.set(id, pinned === 'true' ? Number.MAX_SAFE_INTEGER : null);
    }
  });
  const isPinned = (item: NavigationItemData) =>
    pinnedTimes.get(item.id) != null;
  const pinnedItems = shownNavigation
    .filter(isPinned)
    .sort((a, b) => pinnedTimes.get(b.id)! - pinnedTimes.get(a.id)!);
  const unpinnedItems = shownNavigation.filter(item => !isPinned(item));
  const [isLimitDialogOpen, setIsLimitDialogOpen] = useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [createdFolder, setCreatedFolder] = useState<NavigationFolder>();
  // The folder being deleted keeps its menu until the delete sheet is
  // gone: the sheet lives in the menu, and goes when the menu does.
  const [deletingFolder, setDeletingFolder] = useState<NavigationFolder>();
  // Settings lives under the open document, so the entry only exists
  // while one is open (the only editor page — `/new` always redirects).
  const documentMatch = matchPath(
    { path: '/doc/:id', end: false },
    location.pathname,
  );
  // Off mobile the link skips the menu page and opens the account
  // section straight away.
  const settingsPath = isMobile
    ? '/doc/:id/settings'
    : '/doc/:id/settings/account';
  const settingsUrl = documentMatch?.params.id
    ? href(settingsPath, { id: documentMatch.params.id })
    : null;
  const upgradeUrl = documentMatch?.params.id
    ? href('/doc/:id/settings/subscription', { id: documentMatch.params.id })
    : href('/upgrade');
  const checkoutUrl = documentMatch?.params.id
    ? href('/doc/:id/checkout', { id: documentMatch.params.id })
    : href('/upgrade');
  // A folder just created is listed before the loader lists it, and a
  // folder being renamed carries its new name, so the switch shows both
  // while the navigation still loads. Once the loader lists the new
  // folder it is the loader's alone, which then drops it when the folder
  // is deleted.
  const isCreatedFolderListed = !createdFolder
    || folders.some(({ id }) => id === createdFolder.id);
  if (createdFolder && isCreatedFolderListed) {
    setCreatedFolder(undefined);
  }
  const newFolderNames = new Map<string, string>();
  fetchers.forEach((fetcher) => {
    const name = fetcher.formData?.get('name');

    if (
      fetcher.key.startsWith(RENAME_FOLDER_FETCHER_PREFIX)
      && typeof name === 'string'
    ) {
      newFolderNames.set(
        fetcher.key.slice(RENAME_FOLDER_FETCHER_PREFIX.length),
        name.trim(),
      );
    }
  });
  const listedFolders = isCreatedFolderListed && newFolderNames.size === 0
    ? folders
    : [...folders, ...(isCreatedFolderListed ? [] : [createdFolder])]
        .map(folder => ({
          ...folder,
          name: newFolderNames.get(folder.id) ?? folder.name,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, {
          sensitivity: 'base',
        }));
  // The counts follow a move still on its way. Once the navigation lists
  // the document in its new folder there is nothing left to count.
  const movedCounts = new Map<string, number>();
  stableNavigation.forEach((item) => {
    const movedTo = getFolderId(item);

    if (movedTo === item.folderId) {
      return;
    }

    if (movedTo) {
      movedCounts.set(movedTo, (movedCounts.get(movedTo) ?? 0) + 1);
    }
    if (item.folderId) {
      movedCounts.set(item.folderId, (movedCounts.get(item.folderId) ?? 0) - 1);
    }
  });
  const openFolder = listedFolders.find(
    ({ id }) => id === (pendingFolder ?? folder),
  );
  const menuFolder = openFolder ?? deletingFolder;
  const folderLabel = isDocumentFolder(folder)
    ? FOLDER_LABELS[folder]
    : listedFolders.find(({ id }) => id === folder)?.name;
  const folderGroups: FolderSwitchItem<string>[][] = [
    [
      {
        value: 'all',
        label: FOLDER_LABELS.all,
        icon: 'space',
        count: folderCounts.all,
      },
      {
        value: 'shared',
        label: FOLDER_LABELS.shared,
        icon: 'users',
        count: folderCounts.shared,
      },
      {
        value: 'deleted',
        label: FOLDER_LABELS.deleted,
        icon: 'trash',
        count: folderCounts.deleted,
      },
    ],
    listedFolders.map(({ id, name, count }) => ({
      value: id,
      label: name,
      icon: 'space',
      count: count + (movedCounts.get(id) ?? 0),
    })),
  ];

  useEffect(() => {
    if (!editedDocumentId) {
      return;
    }

    moveToTop(href('/doc/:id', { id: editedDocumentId }));
  }, [editedDocumentId, moveToTop]);

  const setPinned = (item: NavigationItemData) => {
    const pinned = !isPinned(item);
    focusAfterMoveRef.current = item.id;

    if (pinned && listRef.current) {
      // The row goes to the top of the list, so the list follows it.
      scrollSidebarToTop(listRef.current);
    }

    void submit({ pinned: String(pinned), csrf: csrfToken }, {
      method: 'post',
      action: href('/doc/:id/pin', { id: item.id }),
      navigate: false,
      fetcherKey: `${PIN_FETCHER_PREFIX}${item.id}`,
      // The row moves in the same commit the menu closes in, so the menu
      // goes with the row it belonged to instead of fading out.
      flushSync: true,
    });
  };

  const postMove = (item: NavigationItemData, folderId: string | null) => {
    void submit({ folderId: folderId ?? '', csrf: csrfToken }, {
      method: 'post',
      action: href('/doc/:id/move', { id: item.id }),
      navigate: false,
      fetcherKey: `${MOVE_FETCHER_PREFIX}${item.id}`,
      // The row leaves the folder in the same commit the menu closes in.
      flushSync: true,
    });
  };

  // Moves the document and offers to move it back to where it was.
  const moveToFolder = (
    item: NavigationItemData,
    folderId: string | null,
  ) => {
    const fromFolderId = getFolderId(item);
    const index = navigation.findIndex(({ id }) => id === item.id);
    const folderName = (id: string | null) => shortenFolderName(
      listedFolders.find(folder => folder.id === id)?.name ?? '',
    );

    if (index !== -1) {
      setMovedItems(current => new Map(current).set(item.id, {
        item: { ...item, folderId },
        index,
      }));
    }

    postMove(item, folderId);

    const toastId = emitToast({
      type: 'success',
      title: folderId
        ? folderCopies.moved(folderName(folderId))
        : folderCopies.removed(folderName(fromFolderId)),
      actionArea: (
        <ToastAction
          onClick={() => {
            postMove(item, fromFolderId);
            closeToast(toastId);
          }}
        >
          {folderCopies.undo}
        </ToastAction>
      ),
    });
  };

  const renderItem = (item: NavigationItemData) => {
    // The row being deleted keeps the title it had when Delete was chosen:
    // leaving the open document takes its live title along.
    const label = deletingItem?.id === item.id
      ? deletingItem.label
      : liveTitles.get(item.id) ?? item.label;

    return (
      // A row that is pinned or unpinned is drawn anew in its new place
      // rather than travelling there, and its open menu goes with it.
      <li key={`${isPinned(item) ? 'pinned' : 'unpinned'}:${item.to}`}>
        <DocumentItem
          title={label}
          shareState={item.shareState}
          isPinned={isPinned(item)}
          as={NavLink}
          to={item.to}
          onClick={closeOnNavigate}
          actionArea={folder === 'deleted'
            ? <RestoreDocumentMenu documentId={item.id} title={label} />
            : (
                <DocumentRowMenu
                  document={{
                    id: item.id,
                    title: label,
                    shared: item.shareState !== 'private',
                    isOwner: item.isOwner,
                  }}
                  isPinned={isPinned(item)}
                  onPinnedChange={() => setPinned(item)}
                  triggerRef={(trigger) => {
                    if (trigger && focusAfterMoveRef.current === item.id) {
                      focusAfterMoveRef.current = undefined;
                      trigger.focus({ preventScroll: true });
                    }
                  }}
                  onDeleteOpen={() => setDeletingItem({ ...item, label })}
                  onDeleteClosed={() => setDeletingItem(undefined)}
                  folders={listedFolders}
                  folderId={getFolderId(item)}
                  onMove={folderId => moveToFolder(item, folderId)}
                  // TODO: create a folder and move the document into it.
                  onNewFolder={() => {}}
                  onRemoveFromFolder={() => moveToFolder(item, null)}
                />
              )}
        >
          {label}
        </DocumentItem>
      </li>
    );
  };

  const switchFolder = async (nextFolder: string) => {
    setPendingFolder(nextFolder);
    // The URL keeps the folder for this tab, the cookie for the next
    // page that names none.
    await storeUserPrefs({ folder: nextFolder });
    await setSearchParams((searchParams) => {
      searchParams.set(SearchParamNavigation.Folder, nextFolder);
      return searchParams;
    }, { replace: true, preventScrollReset: true });
  };

  return (
    <>
      <Sidebar
        content={(
          <>
            <SidebarStickyHeader>
              <FolderSwitch
                groups={folderGroups}
                value={pendingFolder ?? folder}
                onValueChange={folder => void switchFolder(folder)}
                onNewFolder={() => setIsCreateFolderOpen(true)}
                actionArea={menuFolder && (
                  // Out of sight once the deleted folder has left, while
                  // its sheet still closes.
                  <div className={openFolder ? 'contents' : 'invisible'}>
                    <FolderMenu
                      folder={menuFolder}
                      onDeleteOpen={() => setDeletingFolder(openFolder)}
                      onDeleted={() => switchFolder('all')}
                      onDeleteClosed={() => setDeletingFolder(undefined)}
                    />
                  </div>
                )}
              >
                <CreateFolderDialog
                  open={isCreateFolderOpen}
                  onOpenChange={setIsCreateFolderOpen}
                  onCreated={(createdFolder) => {
                    setCreatedFolder(createdFolder);
                    void switchFolder(createdFolder.id);
                  }}
                />
              </FolderSwitch>
            </SidebarStickyHeader>
            {shownNavigation.length === 0
              ? (
                  <DocumentListEmpty icon="no-docs">
                    {isDocumentFolder(folder)
                      ? EMPTY_FOLDER_COPIES[folder]
                      : (
                          <>
                            {folderCopies.empty}
                            <span className="mt-1 block font-normal text-balance">
                              {folderCopies.emptyHint}
                            </span>
                          </>
                        )}
                  </DocumentListEmpty>
                )
              : (
                  <ul
                    // A new list for every folder, so the rows of one do
                    // not glide into the places of the other.
                    key={folder}
                    ref={listRef}
                    aria-label={folderLabel}
                    aria-busy={isSwitchingFolder}
                    className="flex flex-col gap-1.5"
                  >
                    {/*
                      The heading and the rule are decorative: each pinned
                      row says so itself.
                    */}
                    {[
                      pinnedItems.length > 0 && (
                        <li
                          key="pinned-heading"
                          aria-hidden="true"
                          className="flex h-8 items-center gap-2 pl-3 text-xs text-pca-grey-500"
                        >
                          <Icon icon="pin" className="size-4 shrink-0" />
                          Pinned
                        </li>
                      ),
                      ...pinnedItems.map(renderItem),
                      pinnedItems.length > 0 && unpinnedItems.length > 0 && (
                        <li key="pinned-separator" aria-hidden="true">
                          <Separator decorative className="my-1" />
                        </li>
                      ),
                      ...unpinnedItems.map(renderItem),
                    ]}
                  </ul>
                )}
            {/* Not in the bottom area, which the slim sidebar
                    renders a second time. */}
            <DocumentLimitDialog
              checkoutUrl={isNativeApp ? undefined : checkoutUrl}
              open={isLimitDialogOpen}
              onOpenChange={setIsLimitDialogOpen}
            />
          </>
        )}
        // The upgrade area adds the meter block, the button, and the
        // column gap on top of the footer's base height.
        reservedFooterHeight={showUpgrade && !isNativeApp ? 223 : 123}
        bottomArea={(
          <>
            {showUpgrade && !isNativeApp && (
              <SidebarUpgrade
                documentCount={ownedDocumentCount}
                documentLimit={FREE_DOCUMENT_LIMIT}
                to={upgradeUrl}
              />
            )}
            {documentLimitReached
              ? (
                  <NavigationItem
                    // The sidebar stays open on mobile, the drawer
                    // stacks on top of it.
                    onClick={() => setIsLimitDialogOpen(true)}
                    title="Create Doc"
                    icon="create-doc"
                    as="button"
                    type="button"
                  />
                )
              : (
                  <NavigationItem
                    onClick={closeOnNavigate}
                    title="Create Doc"
                    to={href('/new')}
                    icon="create-doc"
                    as={NavLink}
                  />
                )}
            {settingsUrl && (
              <NavigationItem
                // On mobile the sidebar stays open: the settings drawer
                // stacks on top of it instead of replacing it.
                onClick={isMobile ? undefined : closeOnNavigate}
                title="Settings"
                to={settingsUrl}
                // The dialog opens over the document, so the document
                // keeps the scroll position it is opened from.
                preventScrollReset
                icon="settings"
                // A plain link, so opening the dialog does not mark the
                // entry as the active page.
                as={Link}
              />
            )}
          </>
        )}
      >
        {children}
      </Sidebar>
    </>
  );
}
