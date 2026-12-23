import sanitizeHtml from 'sanitize-html';

/**
 * Removes all HTML markup, script content and control characters from user text.
 * We store clean plain text; React escapes it again on render (defence in depth).
 */
export function sanitizeText(input: string): string {
  const withoutTags = sanitizeHtml(input, {
    allowedTags: [],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'iframe', 'object', 'embed'],
  });

  return withoutTags
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
