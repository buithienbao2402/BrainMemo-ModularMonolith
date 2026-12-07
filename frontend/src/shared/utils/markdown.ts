function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(raw: string): string {
  const inlineCodeTokens: string[] = [];
  let text = raw.replace(/`([^`]+)`/g, (_match, code: string) => {
    const idx = inlineCodeTokens.length;
    inlineCodeTokens.push(
      `<code class="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">${code}</code>`
    );
    return `@@INLINE_CODE_${idx}@@`;
  });

  text = text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, url: string) => {
      const trimmedUrl = url.trim();
      const isSafeUrl = /^(https?:\/\/|\/)/i.test(trimmedUrl);
      if (!isSafeUrl) return label;
      return `<a href="${trimmedUrl}" target="_blank" rel="noopener noreferrer" class="text-primary underline hover:text-primary/80">${label}</a>`;
    })
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__([\s\S]+?)__/g, '<strong>$1</strong>')
    .replace(/~~([\s\S]+?)~~/g, '<del>$1</del>')
    .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>')
    .replace(/(^|\s)_([^_\n]+?)_(?=\s|$|[.,!?;:])/g, '$1<em>$2</em>');

  return text.replace(/@@INLINE_CODE_(\d+)@@/g, (_m, idx: string) => inlineCodeTokens[Number(idx)] ?? '');
}

/**
 * Render Markdown text into sanitized HTML for lesson blocks and previews.
 */
export function renderMarkdownToHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';

  const normalized = escapeHtml(markdown.replace(/\r\n?/g, '\n'));
  const codeBlocks: string[] = [];

  const withCodePlaceholders = normalized.replace(
    /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g,
    (_match, _lang: string, code: string) => {
      const idx = codeBlocks.length;
      const trimmedCode = code.replace(/\n$/, '');
      codeBlocks.push(
        `<pre class="bg-muted p-3 rounded-lg overflow-x-auto text-xs my-3 font-mono"><code>${trimmedCode}</code></pre>`
      );
      return `\n@@CODE_BLOCK_${idx}@@\n`;
    }
  );

  const lines = withCodePlaceholders.split('\n');
  const htmlParts: string[] = [];
  let inUl = false;
  let inOl = false;
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    htmlParts.push(`<p class="my-2 leading-relaxed">${paragraphLines.map(formatInlineMarkdown).join('<br />')}</p>`);
    paragraphLines = [];
  };

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      closeLists();
      continue;
    }

    const codeMatch = trimmed.match(/^@@CODE_BLOCK_(\d+)@@$/);
    if (codeMatch) {
      flushParagraph();
      closeLists();
      htmlParts.push(codeBlocks[Number(codeMatch[1])] ?? '');
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch?.[1] && headingMatch[2] !== undefined) {
      flushParagraph();
      closeLists();
      const level = headingMatch[1].length;
      const headingClasses: Record<number, string> = {
        1: 'text-2xl font-extrabold mt-6 mb-3',
        2: 'text-xl font-bold mt-5 mb-2',
        3: 'text-lg font-bold mt-4 mb-2',
        4: 'text-base font-semibold mt-3 mb-1.5',
        5: 'text-sm font-semibold mt-3 mb-1',
        6: 'text-sm font-medium mt-2 mb-1 text-muted-foreground',
      };
      htmlParts.push(`<h${level} class="${headingClasses[level] ?? ''}">${formatInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph();
      closeLists();
      htmlParts.push('<hr class="my-4 border-border" />');
      continue;
    }

    const blockquoteMatch = trimmed.match(/^&gt;\s?(.*)$/);
    if (blockquoteMatch) {
      flushParagraph();
      closeLists();
      htmlParts.push(
        `<blockquote class="border-l-4 border-primary pl-4 italic text-muted-foreground my-2">${formatInlineMarkdown(blockquoteMatch[1] ?? '')}</blockquote>`
      );
      continue;
    }

    const ulMatch = line.match(/^\s*[-*+]\s+(.+)$/);
    if (ulMatch?.[1] !== undefined) {
      flushParagraph();
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul class="list-disc pl-6 my-2 space-y-1">');
        inUl = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (olMatch?.[1] !== undefined) {
      flushParagraph();
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol class="list-decimal pl-6 my-2 space-y-1">');
        inOl = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    paragraphLines.push(line);
  }

  flushParagraph();
  closeLists();

  return htmlParts.join('');
}
