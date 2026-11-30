import { useEffect, useState } from 'react';
import type {
  HocuspocusProvider,
  onAwarenessChangeParameters,
} from '@hocuspocus/provider';
import { getRemoteCollaborators, type Collaborator } from '~/utils/presence';

function isSameList(current: Collaborator[], next: Collaborator[]) {
  return current.length === next.length
    && current.every((collaborator, index) =>
      collaborator.id === next[index].id
      && collaborator.name === next[index].name
      && collaborator.color === next[index].color);
}

/**
 * The other people currently in the document. The Hocuspocus server broadcasts
 * awareness whenever somebody joins, and drops the state of a connection when
 * it goes away, so this list follows joining and leaving on its own.
 */
export function useCollaborators(
  provider: HocuspocusProvider,
): Collaborator[] {
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);

  useEffect(() => {
    const handleAwarenessChange = ({ states }: onAwarenessChangeParameters) => {
      const next = getRemoteCollaborators(states, provider.document.clientID);

      // Awareness also changes with every cursor move, which is nothing
      // the list shows.
      setCollaborators(current => isSameList(current, next) ? current : next);
    };

    provider.on('awarenessChange', handleAwarenessChange);

    return () => {
      provider.off('awarenessChange', handleAwarenessChange);
    };
  }, [provider]);

  return collaborators;
}
