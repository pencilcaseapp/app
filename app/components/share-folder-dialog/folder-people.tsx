import { useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { useAuthenticityToken } from 'remix-utils/csrf/react';
import {
  InvitedBadge,
  PersonRow,
} from '~/components/share-panel/people-with-access';
import type { FolderPerson, NavigationFolder } from '~/services/document';
import { DropdownMenu } from '~/ui/dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '~/ui/dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';
import { Typography } from '~/ui/typography/typography';
import { getDisplayName } from '~/utils/display-name';
import { RemoveFolderPersonDialog } from './remove-folder-person-dialog';

export interface FolderPeopleProps {
  folder: NavigationFolder;
  people: FolderPerson[];
  /** Leave folder was chosen on one's own row. */
  onLeave: () => void;
}

/*
 * Everybody in a folder by name, whoever has been in it longest first,
 * then the addresses invited to it. They all own the folder alike, so
 * no row says what its person may do, and every row has the menu that
 * takes its person out. On one's own row that is leaving, which takes
 * somebody else in the folder to leave it to.
 */
export const FolderPeople: FC<FolderPeopleProps> = ({
  folder,
  people,
  onLeave,
}) => {
  const [personToRemove, setPersonToRemove] = useState<FolderPerson>();
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const hasOtherMembers = people.some(
    person => !person.pending && !person.isSelf,
  );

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
        <span className="font-normal">{` · ${people.length}`}</span>
      </Typography>
      <ul className="flex flex-col gap-1">
        {people.map(person => (
          <FolderPersonRow
            key={person.id}
            folderId={folder.id}
            person={person}
            canLeave={hasOtherMembers}
            onLeave={onLeave}
            onRemoveMember={() => {
              setPersonToRemove(person);
              setIsRemoveOpen(true);
            }}
          />
        ))}
      </ul>
      <RemoveFolderPersonDialog
        folder={folder}
        person={personToRemove}
        open={isRemoveOpen}
        onOpenChange={setIsRemoveOpen}
      />
    </section>
  );
};

/*
 * A member is taken out after a confirmation, because they lose every
 * document of the folder. An invite nobody accepted goes straight away
 * through the row's own fetcher, and the row is gone while it is on its
 * way.
 */
const FolderPersonRow: FC<{
  folderId: string;
  person: FolderPerson;
  canLeave: boolean;
  onLeave: () => void;
  onRemoveMember: () => void;
}> = ({ folderId, person, canLeave, onLeave, onRemoveMember }) => {
  const removeFetcher = useFetcher();
  const csrfToken = useAuthenticityToken();
  const displayName = getDisplayName(person);

  if (removeFetcher.formData) {
    return null;
  }

  const handleRemoveInvite = () => {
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

  let menuLabel = 'Remove from folder';
  let handleSelect = onRemoveMember;

  if (person.pending) {
    menuLabel = 'Remove invite';
    handleSelect = handleRemoveInvite;
  }
  else if (person.isSelf) {
    menuLabel = 'Leave folder';
    handleSelect = onLeave;
  }

  const hasMenu = !person.isSelf || canLeave;

  return (
    <PersonRow
      person={person}
      badge={person.pending && <InvitedBadge />}
      trailing={hasMenu && (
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
                onSelect={handleSelect}
              >
                {menuLabel}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      )}
    />
  );
};
