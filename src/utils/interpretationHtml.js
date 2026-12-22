import createDOMPurify from 'dompurify';

const tags = 'p div span br hr h1 h2 h3 h4 h5 h6 strong b em i s strike u sub sup mark a ol ul li blockquote table thead tbody tfoot tr th td colgroup col caption'.split(' ');
const properties = new Set('color background-color font-family font-size text-align line-height margin-left font-weight font-style text-decoration border width'.split(' '));
let purifier;
export function safeHtml(value) {
  if (!purifier) {
    purifier = createDOMPurify(window);
    purifier.addHook('uponSanitizeAttribute', (_, attr) => {
      if (attr.attrName === 'href' && !/^(https?:\/\/|mailto:)/i.test(attr.attrValue)) attr.keepAttr = false;
      if (attr.attrName === 'style') {
        attr.attrValue = attr.attrValue.split(';').filter(pair => {
          const [key, val = ''] = pair.split(':').map(s => s.trim());
          return properties.has(key) && /^[\w #%'".,()-]+$/.test(val) &&
            !/(?:url|expression|var|attr|image|paint)\s*\(/i.test(val);
        }).join(';');
      }
    });
  }
  const fragment = purifier.sanitize(value || '', {ALLOWED_TAGS: tags,
    ALLOWED_ATTR: ['href','style','rowspan','colspan','colwidth','scope','start','span'],
    ALLOW_DATA_ATTR:false, ALLOW_ARIA_ATTR:false, RETURN_DOM_FRAGMENT:true});
  const div = document.createElement('div');
  div.append(fragment);
  div.querySelectorAll('table').forEach(table => {
    if (!table.textContent.replace(/[\s\u200b-\u200d\ufeff]/g,'')) table.remove();
  });
  return div.innerHTML;
}
export function plainHtml(text) {
  const p = document.createElement('p');
  p.textContent = text ?? '';
  return '<p>' + p.innerHTML.replace(/\r?\n/g,'<br>') + '</p>';
}
