import { validate as isUuid } from 'uuid';
import { DOCUMENT_FOLDERS, type DocumentFolder } from '~/constants/document';
import { SearchParamNavigation } from '~/constants/search-params';

export function isDocumentFolder(value: unknown): value is DocumentFolder {
  return DOCUMENT_FOLDERS.some(folder => folder === value);
}

/**
 * A folder the navigation can open: one of its own, or the id of one the
 * user made, which the loader checks is theirs.
 */
export function isNavigationFolder(value: unknown): value is string {
  return isDocumentFolder(value)
    || (typeof value === 'string' && isUuid(value));
}

/** The folder a URL names, if it names one the navigation can open. */
export function getFolderSearchParam(url: string | URL): string | undefined {
  const folder = new URL(url).searchParams.get(SearchParamNavigation.Folder);

  return isNavigationFolder(folder) ? folder : undefined;
}

const MAX_TOAST_FOLDER_NAME_LENGTH = 18;

/** A folder's name cut short enough to fit a toast. */
export function shortenFolderName(name: string): string {
  return name.length > MAX_TOAST_FOLDER_NAME_LENGTH
    ? `${name.slice(0, MAX_TOAST_FOLDER_NAME_LENGTH - 1).trimEnd()}…`
    : name;
}

/**
 * A folder shows as shared once somebody else is in it or invited to
 * it, like a document does from its first invite.
 */
export function getFolderIcon(folder: {
  isShared: boolean;
  hasInvites: boolean;
}) {
  return folder.isShared || folder.hasInvites ? 'shared-space' : 'space';
}
