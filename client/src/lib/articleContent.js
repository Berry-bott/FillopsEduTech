// Shared utilities for normalizing blog & news content (both on paste and render)
// so pasted text from Word, Google Docs, or websites uses exact platform typography.

const SAFE_URL_RE = /^(?:https?:|mailto:|\/|#)/i;
const ALLOWED_TAGS = new Set([
  "P", "DIV", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE",
  "STRONG", "B", "EM", "I", "U", "S", "A", "BR", "HR", "PRE", "CODE", "IMG",
]);
const BLOCK_ALIGN_TAGS = new Set(["P", "DIV", "H2", "H3", "BLOCKQUOTE", "LI"]);
const IMAGE_URL_RE =
  /(?<!['"=])(https?:\/\/[^\s<>"']+\.(?:jpg|jpeg|png|gif|webp|svg|bmp|tiff?|avif))(?![^<]*>)/gi;

export function decodeHtmlEntities(html) {
  if (!html) return "";
  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(html);
  return textarea.value;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeHorizontalSpaces(str) {
  return str.replace(/\u00a0/g, " ").replace(/[^\S\r\n]{2,}/g, " ");
}

/**
 * Converts plain text (containing \n newlines) into clean <p> / <p><br /></p> HTML.
 * Multiple consecutive blank lines are collapsed to a single blank line (<p><br /></p>).
 */
export function plainTextToHtml(text) {
  const normalized = normalizeHorizontalSpaces(String(text || ""))
    .replace(/\r\n?/g, "\n")
    .trim();

  if (!normalized) return "";

  const lines = normalized.split("\n");
  const blocks = [];
  let pendingBlank = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (blocks.length > 0) pendingBlank = true;
      continue;
    }
    if (pendingBlank) {
      blocks.push("<p><br /></p>");
      pendingBlank = false;
    }
    blocks.push(`<p>${escapeHtml(line)}</p>`);
  }

  return blocks.join("");
}

const BLOCK_WRAPPER_TAGS = new Set(["P", "DIV", "H2", "H3", "UL", "OL", "BLOCKQUOTE", "PRE", "HR"]);

function sanitizeDomTree(html, { forceParagraphWrap = false } = {}) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${html}</body>`, "text/html");

  const walk = (parent, inPre = false) => {
    const children = Array.from(parent.childNodes);

    for (const node of children) {
      if (node.nodeType === Node.COMMENT_NODE) {
        parent.removeChild(node);
        continue;
      }

      if (node.nodeType === Node.TEXT_NODE) {
        if (!inPre) {
          node.nodeValue = normalizeHorizontalSpaces(node.nodeValue || "");
        }
        continue;
      }

      if (node.nodeType !== Node.ELEMENT_NODE) {
        parent.removeChild(node);
        continue;
      }

      let tag = node.tagName.toUpperCase();

      // Remove non-content / Office XML elements completely
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "XML" || tag === "META" || tag === "LINK" || tag === "O:P") {
        parent.removeChild(node);
        continue;
      }

      // Normalize heading levels so pasted H1/H4-H6 conform to article typography (H2/H3)
      if (tag === "H1" || tag === "H4" || tag === "H5" || tag === "H6") {
        const replacementTag = tag === "H1" ? "h2" : "h3";
        const replacement = doc.createElement(replacementTag);
        while (node.firstChild) replacement.appendChild(node.firstChild);
        const align = node.style?.textAlign;
        if (align && /^(left|center|right|justify)$/i.test(align)) {
          replacement.style.textAlign = align.toLowerCase();
        }
        parent.replaceChild(replacement, node);
        walk(replacement, inPre);
        continue;
      }

      // Unwrap disallowed formatting wrappers (e.g. <span>, <font>, <section>, <article>)
      if (!ALLOWED_TAGS.has(tag)) {
        walk(node, inPre);
        while (node.firstChild) {
          parent.insertBefore(node.firstChild, node);
        }
        parent.removeChild(node);
        continue;
      }

      // Strip all external inline styles/classes/attributes, preserving only safe semantic attrs
      const preservedAlign =
        BLOCK_ALIGN_TAGS.has(tag) &&
        node.style?.textAlign &&
        /^(left|center|right|justify)$/i.test(node.style.textAlign)
          ? node.style.textAlign.toLowerCase()
          : "";
      const preservedHref = tag === "A" ? node.getAttribute("href") : null;
      const preservedSrc = tag === "IMG" ? node.getAttribute("src") : null;
      const preservedAlt = tag === "IMG" ? node.getAttribute("alt") : null;

      for (const attr of Array.from(node.attributes)) {
        node.removeAttribute(attr.name);
      }

      if (preservedAlign) {
        node.style.textAlign = preservedAlign;
      }
      if (tag === "A" && preservedHref && SAFE_URL_RE.test(preservedHref.trim())) {
        node.setAttribute("href", preservedHref.trim());
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
      if (tag === "IMG") {
        if (!preservedSrc) {
          parent.removeChild(node);
          continue;
        }
        node.setAttribute("src", preservedSrc.trim());
        node.setAttribute("alt", preservedAlt || "");
        node.setAttribute("class", "content-img");
      }

      walk(node, inPre || tag === "PRE" || tag === "CODE");
    }
  };

  walk(doc.body, false);

  const hasBlockChild = Array.from(doc.body.children).some((el) =>
    BLOCK_WRAPPER_TAGS.has(el.tagName.toUpperCase())
  );

  // Wrap loose top-level text/inline nodes in <p> when block content exists (or on render)
  // so the first line typed in contentEditable always receives paragraph typography & spacing.
  if (hasBlockChild || forceParagraphWrap) {
    const newChildren = [];
    let inlineRun = [];

    const flushRun = () => {
      const hasMeaningfulContent = inlineRun.some(
        (n) => n.nodeType !== Node.TEXT_NODE || (n.nodeValue || "").trim() !== ""
      );
      if (hasMeaningfulContent) {
        const p = doc.createElement("p");
        for (const n of inlineRun) p.appendChild(n);
        newChildren.push(p);
      } else {
        for (const n of inlineRun) newChildren.push(n);
      }
      inlineRun = [];
    };

    for (const child of Array.from(doc.body.childNodes)) {
      const isBlock =
        child.nodeType === Node.ELEMENT_NODE &&
        BLOCK_WRAPPER_TAGS.has(child.tagName.toUpperCase());
      if (isBlock) {
        flushRun();
        newChildren.push(child);
      } else {
        inlineRun.push(child);
      }
    }
    flushRun();

    doc.body.innerHTML = "";
    for (const node of newChildren) doc.body.appendChild(node);
  }

  return doc.body.innerHTML;
}

function collapseSpacingArtifacts(html) {
  let cleaned = html;

  // Clean leading/trailing <br> inside paragraphs/divs while keeping standalone empty blocks
  cleaned = cleaned
    .replace(/<(p|div)([^>]*)>\s*<br\s*\/?>(?!\s*<\/\1>)/gi, "<$1$2>")
    .replace(/([^>\s])\s*<br\s*\/?>\s*<\/(p|div)>/gi, "$1</$2>");

  // Collapse 1+ consecutive empty blocks into a 30px double-Enter spacer (overlaps 10px margin)
  // and reduce 2+ <br> breaks into a 30px spacer
  cleaned = cleaned
    .replace(
      /(?:<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|&nbsp;|<b>\s*<\/b>|<strong>\s*<\/strong>|<i>\s*<\/i>|<em>\s*<\/em>|\s*)*<\/(?:p|div)>\s*)+/gi,
      '<span class="block -mt-[10px] h-[30px]" aria-hidden="true"></span>'
    )
    .replace(/(?:<br\s*\/?>\s*){2,}/gi, '<span class="block h-[30px]" aria-hidden="true"></span>');

  // Remove leading and trailing empty blocks/spacers at the start/end of content
  cleaned = cleaned
    .replace(/^(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+/gi, "")
    .replace(/(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+$/gi, "");

  return cleaned.trim();
}

function convertBareImageUrls(html) {
  if (!html) return html;
  return html.replace(IMAGE_URL_RE, (url) => (
    `<figure style="margin:2rem 0;">` +
    `<img src="${url}" alt="" class="content-img" style="border-radius:12px;display:block;" />` +
    `</figure>`
  ));
}

/**
 * Sanitizes HTML pasted into RichEditor so pasted content matches typed formatting.
 */
export function sanitizePastedHtml(html) {
  if (!html) return "";
  const preCleaned = String(html)
    .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<o:p[^>]*\/>/gi, "")
    .replace(/&lt;o:p[^&]*&gt;[\s\S]*?&lt;\/o:p&gt;/gi, "")
    .replace(/&lt;o:p[^&]*\/&gt;/gi, "")
    .replace(/(&amp;)+nbsp;/gi, " ")
    .replace(/&nbsp;/gi, " ");

  if (!/<[a-z][\s\S]*>/i.test(preCleaned) && /[\r\n]/.test(preCleaned)) {
    return plainTextToHtml(preCleaned);
  }

  let sanitized = sanitizeDomTree(preCleaned);

  // Clean leading/trailing <br> inside blocks and collapse 2+ empty blocks to 1 <p><br /></p>
  sanitized = sanitized
    .replace(/<(p|div)([^>]*)>\s*<br\s*\/?>(?!\s*<\/\1>)/gi, "<$1$2>")
    .replace(/([^>\s])\s*<br\s*\/?>\s*<\/(p|div)>/gi, "$1</$2>")
    .replace(
      /(?:<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|\s*)*<\/(?:p|div)>\s*){2,}/gi,
      "<p><br /></p>"
    )
    .replace(/(?:<br\s*\/?>\s*){3,}/gi, "<br /><br />")
    .replace(/^(?:\s*<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|\s*)*<\/(?:p|div)>\s*)+/gi, "")
    .replace(/(?:\s*<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|\s*)*<\/(?:p|div)>\s*)+$/gi, "");

  return sanitized.trim();
}

/**
 * Normalizes stored article content (both HTML and plain text) for BlogDetailPage & NewsDetailPage
 * so every post renders with uniform platform typography and spacing.
 */
export function cleanArticleContent(rawContent, { convertBareImages = false } = {}) {
  if (!rawContent) return "";

  let cleaned = decodeHtmlEntities(rawContent)
    .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<o:p[^>]*\/>/gi, "")
    .replace(/&lt;o:p[^&]*&gt;[\s\S]*?&lt;\/o:p&gt;/gi, "")
    .replace(/&lt;o:p[^&]*\/&gt;/gi, "")
    .replace(/(&amp;)+nbsp;/gi, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ");

  const isHtml = /<[a-z][\s\S]*>/i.test(cleaned);

  if (!isHtml) {
    cleaned = plainTextToHtml(cleaned);
  } else {
    cleaned = sanitizeDomTree(cleaned, { forceParagraphWrap: true });
  }

  cleaned = collapseSpacingArtifacts(cleaned);

  if (convertBareImages) {
    cleaned = convertBareImageUrls(cleaned);
  }

  return cleaned.trim();
}
