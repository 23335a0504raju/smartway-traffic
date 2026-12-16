import DOMPurify from 'dompurify';

/** AI reports are untrusted HTML: allow basic formatting and nothing else. */
export function sanitizeReport(html) {
    return DOMPurify.sanitize(String(html ?? ''), {
        ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li',
            'strong', 'b', 'em', 'i', 'u', 'span', 'div', 'code', 'pre',
            'table', 'thead', 'tbody', 'tr', 'th', 'td'],
        ALLOWED_ATTR: [],
    });
}
