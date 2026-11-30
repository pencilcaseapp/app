import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { extractTitleFromYDoc } from '~/utils/yjs';

export const useExtractDocumentTitle = (
  doc: Y.Doc,
  onTitleChange?: (title: string | null) => void,
) => {
  const titleRef = useRef<string | null>(undefined);

  if (titleRef.current === undefined) {
    titleRef.current = extractTitleFromYDoc(doc);
  }

  useEffect(() => {
    const handleTitleChange = () => {
      const newTitle = extractTitleFromYDoc(doc);
      if (newTitle !== titleRef.current) {
        titleRef.current = newTitle;
        onTitleChange?.(newTitle);
      }
    };

    doc.on('update', handleTitleChange);

    return () => {
      doc.off('update', handleTitleChange);
    };
  }, [doc, onTitleChange]);
};
