import { describe, expect, test } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { $createLinkNode } from '@lexical/link';
import * as Y from 'yjs';
import { $createListItemNode, $createListNode } from '@lexical/list';
import { $createImageNode } from '~/ui/editor/nodes/image-node';
import { EDITOR_NODES } from '~/ui/editor/editor-nodes';
import { createHeadlessEditorState } from '~/utils/headless';
import {
  PREVIEW_EAGER_IMAGES,
  renderDocumentPreview,
} from './document-preview';

const src = '/doc/a1e0b1c3-0000-4000-8000-000000000000/assets/'
  + 'b3f1c2d4-0000-4000-8000-000000000000';

describe('renderDocumentPreview', () => {
  test('draws the content the way the editor does', () => {
    const content = createHeadlessEditorState(() => {
      const root = $getRoot();
      root.clear();
      root.append(
        $createHeadingNode('h1').append($createTextNode('Hello')),
        $createParagraphNode().append(
          $createTextNode('bold').toggleFormat('bold'),
        ),
        $createListNode('check').append(
          $createListItemNode(true).append($createTextNode('done')),
        ),
      );
    }, EDITOR_NODES);

    expect(renderDocumentPreview(content)).toMatchSnapshot();
  });

  test('draws an image of ours', () => {
    const content = createHeadlessEditorState(() => {
      $getRoot().append($createImageNode({ src, width: 800, height: 600 }));
    }, EDITOR_NODES);

    const html = renderDocumentPreview(content);

    expect(html).toContain(`<img src="${src}" width="800" height="600"`);
  });

  test('hands an image\'s source over and keeps the original', () => {
    const content = createHeadlessEditorState(() => {
      $getRoot().append($createImageNode({ src, width: 800, height: 600 }));
    }, EDITOR_NODES);

    const html = renderDocumentPreview(content, () => 'https://cdn.example/a');

    expect(html).toContain('<img src="https://cdn.example/a"');
    expect(html).toContain(`data-src="${src}"`);
  });

  test('only loads the images at the top before the page lays out', () => {
    const content = createHeadlessEditorState(() => {
      $getRoot().append(...Array.from(
        { length: PREVIEW_EAGER_IMAGES + 1 },
        () => $createImageNode({ src, width: 800, height: 600 }),
      ));
    }, EDITOR_NODES);

    const html = renderDocumentPreview(content);

    expect(html.match(/loading="eager"/g)).toHaveLength(PREVIEW_EAGER_IMAGES);
    expect(html.match(/loading="lazy"/g)).toHaveLength(1);
  });

  test('leaves an image from elsewhere out', () => {
    const content = createHeadlessEditorState(() => {
      $getRoot().append($createImageNode({
        src: 'https://example.com/tracker.png',
        width: 800,
        height: 600,
      }));
    }, EDITOR_NODES);

    expect(renderDocumentPreview(content)).not.toContain('example.com');
  });

  describe('content written past the editor', () => {
    test.each([
      'img src=x onerror=alert(1)',
      'script',
      'style',
      'noscript',
      'iframe',
    ])('fails on a heading with the tag "%s"', (tag) => {
      const content = withNodeProperties(headingWithLink(), 'heading', {
        __tag: tag,
      });

      expect(() => renderDocumentPreview(content)).toThrow();
    });

    test('drops a style the editor does not set', () => {
      const content = withNodeProperties(headingWithLink(), 'text', {
        __style: 'position: fixed; background: url(https://example.com/x)',
      });

      const html = renderDocumentPreview(content);

      expect(html).not.toContain('style=');
      expect(html).not.toContain('example.com/x');
    });

    test('keeps the indentation of a paragraph', () => {
      const content = createHeadlessEditorState(() => {
        const paragraph = $createParagraphNode().append($createTextNode('a'));
        paragraph.setIndent(2);
        $getRoot().append(paragraph);
      }, EDITOR_NODES);

      expect(renderDocumentPreview(content)).toContain(
        'style="padding-inline-start:',
      );
    });

    test('never links to a script', () => {
      const content = withNodeProperties(headingWithLink(), 'link', {
        __url: 'javascript:alert(1)',
      });

      expect(renderDocumentPreview(content)).not.toContain('javascript:');
    });
  });
});

function headingWithLink() {
  return createHeadlessEditorState(() => {
    const root = $getRoot();
    root.clear();
    root.append($createHeadingNode('h1').append(
      $createTextNode('Hello'),
      $createLinkNode('https://example.com/').append($createTextNode('link')),
    ));
  }, EDITOR_NODES);
}

type SharedNode = Y.XmlText | Y.Map<unknown>;

/** Rewrites node properties in the Yjs state, as a client of its own could. */
function withNodeProperties(
  content: Uint8Array,
  type: string,
  properties: Record<string, string>,
) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, content);

  doc.transact(() => {
    for (const node of sharedNodes(doc.get('root', Y.XmlText))) {
      if (getProperty(node, '__type') !== type) {
        continue;
      }

      for (const [name, value] of Object.entries(properties)) {
        setProperty(node, name, value);
      }
    }
  });

  return Y.encodeStateAsUpdate(doc);
}

function sharedNodes(parent: Y.XmlText): SharedNode[] {
  const nodes: SharedNode[] = [parent];

  for (const { insert } of parent.toDelta()) {
    if (insert instanceof Y.XmlText) {
      nodes.push(...sharedNodes(insert));
    }
    else if (insert instanceof Y.Map) {
      nodes.push(insert);
    }
  }

  return nodes;
}

function getProperty(node: SharedNode, name: string) {
  return node instanceof Y.Map ? node.get(name) : node.getAttribute(name);
}

function setProperty(node: SharedNode, name: string, value: string) {
  if (node instanceof Y.Map) {
    node.set(name, value);
  }
  else {
    node.setAttribute(name, value);
  }
}
