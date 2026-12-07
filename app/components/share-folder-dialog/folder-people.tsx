import type { FC } from 'react';
import { href, useFetcher } from 'react-router';
import { useAuthenticityToken } from 'remix-utils/csrf/react';
import {
  InvitedBadge,
  PersonRow,
} from '~/components/share-panel/people-with-access';
import type { FolderPerson } from '~/services/document';
import { DropdownMenu } from '~/ui/dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '~/ui/dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';
import { Typography } from '~/ui/typography/typography';
import { getDisplayName } from '~/utils/display-name';

export interface FolderPeopleProps {
  folderId: string;
  /** Left out while the list is on its way. */
  people?: FolderPerson[];
}

/*
 * Everybody in a folder by name, whoever has been in it longest first,
 * then the addresses invited to it. They all own the folder alike, so
 * no row says what its person may do, and every row but one's own has
 * the menu that takes the person out.
 */
export const FolderPeople: FC<FolderPeopleProps> = ({ folderId, people }) => {
  return (
    <section>
      <Typography
        variant="bodyTiny"
        fontWeight="semibold"
        as="h3"
        textColorLight="grey-600"
        textColorDark="grey-400"
        className="pb-2"
      >
        People with access
        {people && (
          <span className="font-normal">{` · ${people.length}`}</span>
        )}
      </Typography>
      <ul className="flex flex-col gap-1">
        {people?.map(person => (
          <FolderPersonRow
            key={person.id}
            folderId={folderId}
            person={person}
          />
        ))}
      </ul>
    </section>
  );
};

/*
 * Removing acts straight away through the row's own fetcher, and the
 * row is gone while it is on its way.
 */
const FolderPersonRow: FC<{
  folderId: string;
  person: FolderPerson;
}> = ({ folderId, person }) => {
  const removeFetcher = useFetcher();
  const csrfToken = useAuthenticityToken();
  const displayName = getDisplayName(person);

  if (removeFetcher.formData) {
    return null;
  }

  const handleRemove = () => {
    removeFetcher.submit(
      { csrf: csrfToken },
      {
        method: 'post',
        action: href('/folders/:id/people/:personId/remove', {
          id: folderId,
          personId: person.id,
        }),
      },
    );
  };

  return (
    <PersonRow
      person={person}
      badge={person.pending && <InvitedBadge />}
      trailing={!person.isSelf && (
        <DropdownMenu isDropdownOnMobile>
          <DropdownMenuTrigger iconTitle={`Options for ${displayName}`} />
          <DropdownMenuPortal>
            <DropdownMenuContent
              align="end"
              variant="solid"
              className="min-w-48!"
            >
              <DropdownMenuItem
                as="button"
                color="danger"
                onSelect={handleRemove}
              >
                {person.pending ? 'Remove invite' : 'Remove from folder'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      )}
    />
  );
};
