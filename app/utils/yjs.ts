import * as Y from 'yjs';

export function extractTitleFromYDoc(ydoc: Y.Doc): string | null {
  const root = ydoc.get('root', Y.XmlText);

  for (const delta of root.toDelta()) {
    if (!(delta.insert instanceof Y.XmlText)) {
      continue;
    }

    const text = getTextFromXmlText(delta.insert).trim();
    if (text === '') {
      return null;
    }

    return text.length > 70 ? `${text.slice(0, 70).trimEnd()} …` : text;
  }

  return null;
}

export function getTextFromXmlText(xmlText: Y.XmlText): string {
  let text = '';

  for (const delta of xmlText.toDelta()) {
    if (typeof delta.insert === 'string') {
      text += delta.insert;
    }
    else if (delta.insert instanceof Y.XmlText) {
      text += getTextFromXmlText(delta.insert);
    }
  }

  return text;
}
