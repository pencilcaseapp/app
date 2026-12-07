import type { Route } from './+types/doc';
import {
  Link,
  Outlet,
  redirect,
  data,
  matchPath,
  useRevalidator,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { CollaborativeEditor } from '~/components/collaborative-editor/collaborative-editor';
import {
  inviteCollaborator,
  InviteCollaboratorError,
  listInvitedCollaborators,
  openDocument,
  OpenDocumentError,
} from '~/services/document';
import { ClientOnly } from '~/ui/client-only/client-only';
import { EditorPreview } from '~/ui/editor/editor-preview';
import { href } from 'react-router';
import { optionalUserSessionContext } from '~/contexts/user-session';
import { getSignInUrl } from '~/services/auth';
import { returnFormError, validateForm } from '~/utils/form';
import { useDocumentTitle } from '~/contexts/document-title';
import { useEditedDocument } from '~/contexts/edited-document';
import { useLeavingDocument } from '~/contexts/leaving-document';
import { useCallback, useState, type ReactNode } from 'react';
import { MenuOrSignInButton } from '~/components/menu-or-sign-in-button/menu-or-sign-in-button';
import { SharePanel } from '~/components/share-panel/share-panel';
import { Button } from '~/ui/button/button';
import { DocEmptyState } from '~/components/doc-empty-state/doc-empty-state';
import { PageTitle } from '~/components/page-title/page-title';
import { isNativeAppRequest } from '~/utils/native-app';
import { getUserPresenceIdentity } from '~/utils/presence';
import { Notification } from '~/ui/notification/notification';
import {
  DELETED_DOCUMENT_RETENTION_DAYS,
  documentInviteCopies,
} from '~/constants/document';
import {
  inviteFormSchema,
  type InviteFormResult,
} from '~/components/share-panel/invite-form';
import { assertNever } from '~/utils/assert-never';

enum DocumentError {
  NotFound,
  PermissionDenied,
}

const DELETED_DOCUMENT_NOTICE = 'This document is deleted and will be'
  + ` removed for good in ${DELETED_DOCUMENT_RETENTION_DAYS} days.`;

const inviteErrorMessages = {
  [InviteCollaboratorError.SubscriptionRequired]:
    documentInviteCopies.subscriptionRequired,
  [InviteCollaboratorError.Owner]: documentInviteCopies.owner,
  [InviteCollaboratorError.TooManyInvites]:
    documentInviteCopies.tooManyInvites,
  [InviteCollaboratorError.AlreadyInvited]:
    documentInviteCopies.alreadyInvited,
};

/**
 * Deleting or leaving the open document heads to the start page, which
 * opens another one. Reloading it on the way would flash the deleted
 * notice first, and opening a shared document connects the viewer to it
 * again.
 */
export function shouldRevalidate({
  currentParams,
  formAction,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (
    currentParams.id
    && (
      formAction === href('/doc/:id/delete', { id: currentParams.id })
      || formAction === href('/doc/:id/leave', { id: currentParams.id })
    )
  ) {
    return false;
  }

  // The open document may have gone with the folder, and the sidebar
  // opens another one right after: a reload on the way would flash the
  // deleted notice.
  if (formAction && matchPath('/folders/:id/delete', formAction)) {
    return false;
  }

  return defaultShouldRevalidate;
}

export async function loader({ params, context, request }: Route.LoaderArgs) {
  const user = context.get(optionalUserSessionContext);
  const canonicalId = params.id.toLowerCase();

  // The live server only knows a document by its id in lower case.
  if (params.id !== canonicalId) {
    return redirect(href('/doc/:id', { id: canonicalId }));
  }

  const documentUrl = href(`/doc/:id`, { id: params.id });
  const [error, document] = await openDocument(params.id, user ?? undefined);

  if (error !== null) {
    switch (error) {
      case OpenDocumentError.NotFound: {
        return data({
          ok: false as const,
          error: DocumentError.NotFound,
          signInUrl: user ? null : getSignInUrl(href('/')),
        }, {
          status: 404,
        });
      }

      case OpenDocumentError.PermissionDenied: {
        if (!user) {
          return redirect(getSignInUrl(documentUrl));
        }

        return data({
          ok: false as const,
          error: DocumentError.PermissionDenied,
          signInUrl: null,
        }, {
          status: 403,
        });
      }

      default: {
        assertNever(error);
      }
    }
  }

  // A visitor who just joined the document is redirected so the sidebar loader
  // re-runs and the document shows up in their nav. Only happens once.
  if (document.hasJoined) {
    return redirect(documentUrl);
  }

  const isOwner = !!user && document.isOwner;
  // The people with access are for whom the document belongs to, who
  // head the list themselves, and for the people invited to it. Whoever
  // came in through the link learns no names.
  let owner = null;

  if (isOwner) {
    owner = { name: user.name, email: user.email };
  }
  else if (document.isInvited) {
    owner = document.owner;
  }

  return {
    ok: true as const,
    documentTitle: document.title,
    signInUrl: user ? null : getSignInUrl(documentUrl),
    isSignedIn: !!user,
    isOwner,
    owner,
    invited: owner ? await listInvitedCollaborators(params.id) : [],
    hasSubscription: user?.hasSubscription ?? false,
    isNativeApp: isNativeAppRequest(request),
    linkShared: document.linkShared,
    linkAccess: document.linkAccess,
    deleted: document.deleted,
    readOnly: document.readOnly,
    preview: document.preview,
    assetUrls: document.assetUrls,
    presence: user ? getUserPresenceIdentity(user) : null,
    shareUrl: new URL(documentUrl, request.url).toString(),
  };
}

/**
 * Invites somebody by e-mail from the share panel's form. A refused invite
 * comes back as an error on the address field; the other actions of the
 * panel have resource routes of their own.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(optionalUserSessionContext);

  if (!user) {
    throw data('Forbidden', { status: 403 });
  }

  const form = await validateForm(request, inviteFormSchema);

  if (!form.ok) {
    return form.formState;
  }

  const [error, result] = await inviteCollaborator({
    documentId: params.id,
    user,
    email: form.data.email,
    access: form.data.access,
  });

  if (error === InviteCollaboratorError.PermissionDenied) {
    throw data('Forbidden', { status: 403 });
  }

  if (error !== null) {
    return returnFormError(form.data, {
      email: { message: inviteErrorMessages[error] },
    });
  }

  return {
    ok: true,
    invited: { email: result.email },
  } satisfies InviteFormResult;
}

export default function ({ params, loaderData }: Route.ComponentProps) {
  const [title, setTitle] = useDocumentTitle(
    params.id,
    loaderData.ok ? loaderData.documentTitle : '',
  );
  const { reportDocumentEdit } = useEditedDocument();
  const { revalidate } = useRevalidator();
  // Counts the connections the server closed on us. Once the loader has
  // said what we may do now, the editor is remounted to reconnect with
  // that — whether or not the answer changed.
  const [reconnects, setReconnects] = useState(0);
  const onFirstEdit = useCallback(
    () => reportDocumentEdit(params.id),
    [reportDocumentEdit, params.id],
  );
  const { isLeavingDocument } = useLeavingDocument();
  const onAccessRevoked = useCallback(async () => {
    // Deleting or leaving it from the sidebar closes the connection too,
    // but another document opens right after, and a reload on the way
    // would flash the deleted notice.
    if (isLeavingDocument(params.id)) {
      return;
    }

    await revalidate();
    setReconnects(count => count + 1);
  }, [revalidate, isLeavingDocument, params.id]);
  const deleted = loaderData.ok && loaderData.deleted;
  const readOnly = loaderData.ok && loaderData.readOnly;

  // Settings is nested below this route, so both empty states render the
  // outlet too: the dialog opens over them instead of the sidebar's
  // Settings entry leading nowhere.
  if (!loaderData.ok && loaderData.error === DocumentError.NotFound) {
    return (
      <>
        <DocEmptyState
          title="Not Found"
          description="It may have been deleted, moved, or the link you followed is taking you nowhere."
          actionArea={<Button as={Link} to="/">Go home</Button>}
          signInUrl={loaderData.signInUrl}
          imageSrcLight="/lost-pencil-light.svg"
          imageSrcDark="/lost-pencil-dark.svg"
        />
        <Outlet />
      </>
    );
  }

  if (!loaderData.ok && loaderData.error === DocumentError.PermissionDenied) {
    return (
      <>
        <DocEmptyState
          title="Permission Denied"
          description="You do not have permission to view this document. Please ask the owner to share the doc with you."
          signInUrl={loaderData.signInUrl}
        />
        <Outlet />
      </>
    );
  }

  const notification = deleted && (
    <Notification variant="warning" title={DELETED_DOCUMENT_NOTICE} />
  );
  const topbarLeft = (
    <MenuOrSignInButton
      signInUrl={loaderData.ok ? loaderData.signInUrl : null}
    />
  );
  // Everybody signed in sees how the document is shared, and only whom
  // it belongs to changes that.
  let topbarRight: ReactNode = null;

  if (loaderData.ok && loaderData.isSignedIn && !deleted) {
    topbarRight = (
      <SharePanel
        documentId={params.id}
        linkShared={loaderData.linkShared}
        linkAccess={loaderData.linkAccess}
        shareUrl={loaderData.shareUrl}
        owner={loaderData.owner}
        invited={loaderData.invited}
        readOnly={!loaderData.isOwner}
        showUpgrade={!loaderData.hasSubscription}
        isNativeApp={loaderData.isNativeApp}
      />
    );
  }

  const preview = loaderData.ok ? loaderData.preview : null;

  return (
    <>
      <PageTitle>{title}</PageTitle>
      <ClientOnly
        fallback={(
          <EditorPreview
            html={preview ?? ''}
            topbarLeft={topbarLeft}
            topbarRight={topbarRight}
            notification={notification}
            editable={!readOnly}
          />
        )}
      >
        <CollaborativeEditor
          // Deleting, restoring or a change of access changes what the
          // live server grants, so the editor reconnects.
          key={`${params.id}:${readOnly}:${reconnects}`}
          id={params.id}
          presence={loaderData.ok ? loaderData.presence : null}
          onTitleChange={setTitle}
          onFirstEdit={onFirstEdit}
          onAccessRevoked={onAccessRevoked}
          editable={!readOnly}
          preview={preview}
          assetUrls={loaderData.ok ? loaderData.assetUrls : undefined}
          notification={notification}
          topbarLeft={topbarLeft}
          topbarRight={topbarRight}
        />
      </ClientOnly>
      <Outlet />
    </>
  );
}
