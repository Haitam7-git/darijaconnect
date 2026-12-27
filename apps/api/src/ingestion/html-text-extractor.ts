import { UnprocessableEntityException } from '@nestjs/common';
import { parse } from 'parse5';

interface HtmlAttribute {
  name: string;
  value: string;
}

interface HtmlNode {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: HtmlAttribute[];
  childNodes?: HtmlNode[];
}

const REMOVED_ELEMENTS = new Set([
  'head',
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'canvas',
  'iframe',
  'form',
  'button',
  'input',
  'select',
  'textarea',
  'nav',
  'footer',
  'aside',
]);

const TEXT_BLOCKS = new Set([
  'address',
  'article',
  'blockquote',
  'br',
  'dd',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'li',
  'main',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
]);

const REMOVED_ROLES = new Set(['banner', 'contentinfo', 'navigation']);

export class HtmlTextExtractor {
  extract(body: Buffer, contentType: string, charset?: string | null): string {
    let text: string;

    if (contentType === 'text/plain') {
      text = this.decode(body, charset);
    } else if (contentType === 'text/html' || contentType === 'application/xhtml+xml') {
      const document = parse(this.decode(body, charset)) as unknown as HtmlNode;
      const root = this.findContentRoot(document);
      text = this.collectText(root);
    } else {
      throw new UnprocessableEntityException('This source content type is not supported.');
    }

    const normalized = text
      .normalize('NFC')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!normalized) {
      throw new UnprocessableEntityException('The source contains no extractable text.');
    }

    return normalized;
  }

  private decode(body: Buffer, charset?: string | null): string {
    try {
      return new TextDecoder(charset?.trim() || 'utf-8').decode(body);
    } catch {
      throw new UnprocessableEntityException('The source text encoding is not supported.');
    }
  }

  private findContentRoot(document: HtmlNode): HtmlNode {
    const stack = [document];
    let body: HtmlNode | undefined;

    while (stack.length > 0) {
      const node = stack.pop();

      if (!node) {
        continue;
      }

      const tag = node.tagName?.toLowerCase();

      if (tag === 'body' && !body) {
        body = node;
      }

      const role = this.attribute(node, 'role')?.toLowerCase();

      if (tag === 'main' || tag === 'article' || role === 'main') {
        return node;
      }

      const children = node.childNodes ?? [];

      for (let index = children.length - 1; index >= 0; index -= 1) {
        stack.push(children[index]);
      }
    }

    return body ?? document;
  }

  private collectText(root: HtmlNode): string {
    const output: string[] = [];
    const stack: Array<{ node: HtmlNode; closing: boolean }> = [{ node: root, closing: false }];

    while (stack.length > 0) {
      const entry = stack.pop();

      if (!entry) {
        continue;
      }

      const { node, closing } = entry;

      if (closing) {
        if (node.tagName && TEXT_BLOCKS.has(node.tagName.toLowerCase())) {
          output.push('\n');
        }
        continue;
      }

      if (node.nodeName === '#text') {
        if (node.value) {
          output.push(node.value);
        }
        continue;
      }

      const tag = node.tagName?.toLowerCase();

      if (tag && this.shouldRemove(node, tag)) {
        continue;
      }

      if (tag && TEXT_BLOCKS.has(tag)) {
        output.push('\n');
        stack.push({ node, closing: true });
      }

      const children = node.childNodes ?? [];

      for (let index = children.length - 1; index >= 0; index -= 1) {
        stack.push({ node: children[index], closing: false });
      }
    }

    return output.join('');
  }

  private shouldRemove(node: HtmlNode, tag: string): boolean {
    if (REMOVED_ELEMENTS.has(tag)) {
      return true;
    }

    if (node.attrs?.some((attribute) => attribute.name === 'hidden')) {
      return true;
    }

    if (this.attribute(node, 'aria-hidden')?.toLowerCase() === 'true') {
      return true;
    }

    const role = this.attribute(node, 'role')?.toLowerCase();

    return role ? REMOVED_ROLES.has(role) : false;
  }

  private attribute(node: HtmlNode, name: string): string | undefined {
    return node.attrs?.find((attribute) => attribute.name === name)?.value;
  }
}
