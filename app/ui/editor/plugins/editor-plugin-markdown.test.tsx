import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import {
  LexicalExtensionComposer,
} from '@lexical/react/LexicalExtensionComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createCodeNode } from '@lexical/code-core';
import { $createHeadingNode } from '@lexical/rich-text';
import {
  $createParagraphNode,
  $getRoot,
  defineExtension,
  type ElementNode,
  type LexicalEditor,
  PASTE_COMMAND,
} from 'lexical';
import { EDITOR_NODES } from '../editor-nodes';
import { EditorPluginMarkdown } from './editor-plugin-markdown';

let editor: LexicalEditor;

const EditorRef: React.FC = () => {
  [editor] = useLexicalComposerContext();
  return null;
};

function setBlock($createBlock: () => ElementNode) {
  editor.update(() => {
    const block = $createBlock();
    $getRoot().clear().append(block);
    block.select();
  }, { discrete: true });
}

async function paste(clipboard: Record<string, string>) {
  const event = {
    clipboardData: {
      types: Object.keys(clipboard),
      files: [],
      getData: (type: string) => clipboard[type] ?? '',
    },
    preventDefault: vi.fn(),
  } as unknown as ClipboardEvent;

  await act(async () => {
    editor.dispatchCommand(PASTE_COMMAND, event);
  });
}

/** The content without the classes and wrappers a test does not care for. */
function html() {
  const root = editor.getRootElement()!.cloneNode(true) as HTMLElement;

  root.querySelectorAll('span').forEach(
    span => span.replaceWith(...span.childNodes),
  );
  root.querySelectorAll('*').forEach((element) => {
    element.getAttributeNames()
      .filter(name => !['href', 'aria-checked'].includes(name))
      .forEach(name => element.removeAttribute(name));
  });

  return root.innerHTML;
}

beforeEach(() => {
  render(
    <LexicalExtensionComposer
      extension={defineExtension({
        name: 'test',
        namespace: 'test',
        onError: (error) => {
          throw error;
        },
        nodes: EDITOR_NODES,
      })}
      contentEditable={null}
    >
      <EditorRef />
      <RichTextPlugin
        contentEditable={<ContentEditable aria-label="editor" />}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <ListPlugin />
      <EditorPluginMarkdown />
    </LexicalExtensionComposer>,
  );
  setBlock($createParagraphNode);
});

describe('EditorPluginMarkdown', () => {
  test('formats Markdown pasted into a new document', async () => {
    setBlock(() => $createHeadingNode('h1'));

    await paste({
      'text/plain': [
        '# Papaya Salad',
        '',
        '**Serves:** 2',
        '**Source:** [Kitchen](https://example.com/salad/)',
        '',
        '## Ingredients',
        '',
        '- 2 garlic cloves',
        '- Thai chilies',
        '',
        '## Method',
        '',
        '1. Crush the garlic.',
        '2. Add the papaya.',
      ].join('\n'),
    });

    expect(html()).toBe(
      '<h1>Papaya Salad</h1>'
      + '<p><strong>Serves:</strong> 2<br><strong>Source:</strong> '
      + '<a href="https://example.com/salad/">Kitchen</a></p>'
      + '<h2>Ingredients</h2>'
      + '<ul><li>2 garlic cloves</li><li>Thai chilies</li></ul>'
      + '<h2>Method</h2>'
      + '<ol><li>Crush the garlic.</li><li>Add the papaya.</li></ol>',
    );
  });

  test('formats a pasted checklist', async () => {
    await paste({ 'text/plain': '- [ ] Garlic\n- [x] Papaya' });

    expect(html()).toBe(
      '<ul><li aria-checked="false">Garlic</li>'
      + '<li aria-checked="true">Papaya</li></ul>',
    );
  });

  test('formats Markdown with Windows line endings', async () => {
    await paste({ 'text/plain': '## Notes\r\n\r\n---\r\n\r\nDone' });

    expect(html()).toBe('<h2>Notes</h2><hr><p>Done</p>');
  });

  test('formats Markdown a code editor copied with its colours', async () => {
    await paste({
      'text/plain': '## Notes',
      'text/html': '<div><span style="color: #00f">## Notes</span></div>',
    });

    expect(html()).toBe('<h2>Notes</h2>');
  });

  test('keeps the formatting of pasted HTML', async () => {
    await paste({
      'text/plain': '# Not a heading',
      'text/html': '<p><strong># Not a heading</strong></p>',
    });

    expect(html()).toBe('<p><strong># Not a heading</strong></p>');
  });

  test('keeps the blank lines of text without Markdown', async () => {
    await paste({ 'text/plain': 'First\n\nSecond' });

    expect(html()).toBe('<p>First</p><p><br></p><p>Second</p>');
  });

  test('leaves a pasted address as it is', async () => {
    await paste({ 'text/plain': 'https://example.com/_salad_/__v3__' });

    expect(html()).toBe('<p>https://example.com/_salad_/__v3__</p>');
  });

  test('leaves an address inside Markdown as it is', async () => {
    await paste({
      'text/plain': '**https://example.com** and https://example.com/_a_/b',
    });

    expect(html()).toBe(
      '<p><strong>https://example.com</strong>'
      + ' and https://example.com/_a_/b</p>',
    );
  });

  test('leaves Markdown pasted into a code block as it is', async () => {
    setBlock(() => $createCodeNode());

    await paste({ 'text/plain': '# Heading\n- Item' });

    expect(html()).toBe('<code># Heading<br>- Item</code>');
  });
});
