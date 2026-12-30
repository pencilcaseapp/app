import { useEffect } from 'react';
import { $insertGeneratedNodes } from '@lexical/clipboard';
import { $isCodeNode } from '@lexical/code-core';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import {
  $generateNodesFromMarkdownString,
  CHECK_LIST,
  TRANSFORMERS,
  type ElementTransformer,
  type TextMatchTransformer,
} from '@lexical/markdown';
import { $createHorizontalRuleNode, $isHorizontalRuleNode, HorizontalRuleNode } from '@lexical/extension';
import {
  $addUpdateTag,
  $getSelection,
  $isLineBreakNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_LOW,
  PASTE_COMMAND,
  PASTE_TAG,
  type LexicalNode,
} from 'lexical';

/**
 * Turns Markdown into formatting, both while it is typed and when it is
 * pasted as text.
 */
export const EditorPluginMarkdown: React.FC = () => {
  const [editor] = useLexicalComposerContext();

  useEffect(() => editor.registerCommand(
    PASTE_COMMAND,
    (event) => {
      if (!('clipboardData' in event) || !event.clipboardData) {
        return false;
      }

      const selection = $getSelection();
      const markdown = readMarkdown(event.clipboardData);

      if (!markdown || !$isRangeSelection(selection)) {
        return false;
      }

      const block = selection.anchor.getNode().getTopLevelElement();

      if ($isCodeNode(block)) {
        return false;
      }

      const nodes = $generateNodesFromMarkdownString(
        markdown,
        MARKDOWN_TRANSFORMERS,
      );

      if (nodes.every($isPlainParagraph)) {
        return false;
      }

      event.preventDefault();
      // Tagged like the pastes Lexical handles itself.
      $addUpdateTag(PASTE_TAG);
      $insertGeneratedNodes(editor, nodes, selection);

      return true;
    },
    COMMAND_PRIORITY_LOW,
  ), [editor]);

  return <MarkdownShortcutPlugin transformers={MARKDOWN_TRANSFORMERS} />;
};

/** Formatting an HTML clipboard brings along, which then wins. */
const FORMATTED_HTML
  = /<(h[1-6]|ul|ol|li|blockquote|pre|code|table|img|a|b|strong|i|em)\b/i;

/**
 * The pasted text, unless the clipboard holds something richer. HTML alone
 * does not count: code editors add it for the colours of the Markdown
 * source.
 */
function readMarkdown(clipboardData: DataTransfer) {
  if (clipboardData.getData('application/x-lexical-editor')) {
    return null;
  }

  if (FORMATTED_HTML.test(clipboardData.getData('text/html'))) {
    return null;
  }

  return clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
}

/** Whether the text held no Markdown, so Lexical can paste it as it is. */
function $isPlainParagraph(node: LexicalNode) {
  return $isParagraphNode(node) && node.getChildren().every((child) => {
    const isPlainText = $isTextNode(child) && child.getFormat() === 0;

    return isPlainText || $isLineBreakNode(child);
  });
}

const HORIZONTAL_RULE: ElementTransformer = {
  dependencies: [HorizontalRuleNode],
  export: (node) => {
    return $isHorizontalRuleNode(node) ? '---' : null;
  },
  regExp: /^(---|\*\*\*|___)\s?$/,
  replace: (parentNode, _children, _match, isImport) => {
    const line = $createHorizontalRuleNode();
    if (isImport || parentNode.getNextSibling() != null) {
      parentNode.replace(line);
    }
    else {
      parentNode.insertBefore(line);
    }
    line.selectNext();
  },
  type: 'element',
};

/**
 * Keeps the underscores of an address from being read as italic. It becomes
 * a link in `EditorPluginAutoLink`.
 */
const PLAIN_URL: TextMatchTransformer = {
  dependencies: [],
  importRegExp: /https?:\/\/[^\s<>*`]+/,
  regExp: /https?:\/\/[^\s<>*`]+$/,
  replace: () => {},
  type: 'text-match',
};

// The first match wins, and `- [ ]` is a bulleted list too.
const MARKDOWN_TRANSFORMERS = [
  CHECK_LIST,
  ...TRANSFORMERS,
  HORIZONTAL_RULE,
  PLAIN_URL,
];
