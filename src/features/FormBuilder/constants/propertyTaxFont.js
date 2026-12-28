/**
 * Ghanshyam advance widths (units / 1000 em) for printable ASCII.
 *
 * The property-tax template uses the legacy Gujarati encoding, so every
 * printable value is still ASCII on the wire. Keeping the widths here (instead
 * of asking the browser for them) means the live preview and the pdf-lib
 * export wrap the exact same way.
 */
const GHANSHYAM_WIDTHS = [
  260, 307, 299, 309, 445, 726, 10, 275, 219, 219, 10, 457, 253, 317, 259, 298,
  457, 445, 450, 445, 457, 457, 455, 457, 457, 457, 260, 307, 10, 457, 10, 452,
  592, 400, 675, 589, 466, 497, 580, 590, 684, 229, 689, 619, 635, 656, 645, 249,
  485, 461, 315, 608, 438, 704, 699, 485, 610, 552, 10, 10, 10, 10, 10, 405,
  10, 742, 638, 567, 435, 486, 544, 602, 510, 220, 630, 544, 549, 506, 574, 605,
  460, 489, 405, 582, 534, 516, 483, 552, 645, 552, 570, 380, 10, 380, 651,
];

const DEFAULT_WIDTH = 500;
const GUJARATI_ZERO_WIDTH_MARK = /[\u0A81\u0A82\u0ABC\u0AC1-\u0AC8\u0ACD\u0AE2\u0AE3]/;
const GUJARATI_SIDE_SIGN = /[\u0A83\u0ABE-\u0AC0\u0AC9\u0ACB\u0ACC]/;

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('gu', { granularity: 'grapheme' })
    : null;

function splitGraphemes(text) {
  const str = String(text || '');
  if (!graphemeSegmenter) return Array.from(str);
  return Array.from(graphemeSegmenter.segment(str), (part) => part.segment);
}

/** Width of a legacy-encoded or Gujarati Unicode string at `size` points. */
export function measureGhanshyamText(text, size) {
  let total = 0;
  for (const ch of String(text || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      total += GHANSHYAM_WIDTHS[code - 32];
    } else if (code >= 0x0a80 && code <= 0x0aff) {
      if (GUJARATI_ZERO_WIDTH_MARK.test(ch)) {
        total += 0;
      } else if (GUJARATI_SIDE_SIGN.test(ch)) {
        total += 260;
      } else {
        total += 720;
      }
    } else {
      total += DEFAULT_WIDTH;
    }
  }
  return (total / 1000) * size;
}

/** Largest size between `minSize` and `maxSize` that keeps a single line fitting. */
export function fitGhanshyamText(text, maxWidth, maxSize = 12.5, minSize = 6.5) {
  let size = maxSize;
  while (size > minSize && measureGhanshyamText(text, size) > maxWidth) size -= 0.1;
  return Math.max(minSize, Math.round(size * 10) / 10);
}

/**
 * Greedy word wrap with a grapheme fallback for long unbroken words.
 * Explicit newlines are preserved as empty lines.
 */
export function wrapGhanshyamText(text, maxWidth, size) {
  const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    let line = '';
    for (const word of trimmed.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measureGhanshyamText(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }

      if (line) {
        lines.push(line);
      }

      if (measureGhanshyamText(word, size) <= maxWidth) {
        line = word;
        continue;
      }

      let piece = '';
      for (const ch of splitGraphemes(word)) {
        if (piece && measureGhanshyamText(piece + ch, size) > maxWidth) {
          lines.push(piece);
          piece = '';
        }
        piece += ch;
      }
      line = piece;
    }

    if (line) lines.push(line);
  }

  return lines.length ? lines : [''];
}

function layoutWordsAcrossWidths(text, widths, size) {
  const paragraphs = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  if (!paragraphs.length || !widths.length) return { lines: [], overflow: false };

  const lines = [];
  let boxIdx = 0;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
    if (pIdx > 0) {
      boxIdx += 1;
    }
    const words = paragraphs[pIdx].split(/\s+/);
    let current = '';

    for (let wIdx = 0; wIdx < words.length; wIdx += 1) {
      const word = words[wIdx];
      while (boxIdx < widths.length) {
        const maxWidth = widths[boxIdx];
        const candidate = current ? `${current} ${word}` : word;
        if (measureGhanshyamText(candidate, size) <= maxWidth) {
          current = candidate;
          break;
        }

        if (current) {
          lines[boxIdx] = current;
          current = '';
          boxIdx += 1;
          continue;
        }

        if (boxIdx === widths.length - 1) {
          const rest = words.slice(wIdx).join(' ');
          lines[boxIdx] = rest;
          return { lines, overflow: measureGhanshyamText(rest, size) > maxWidth };
        }

        let head = '';
        const graphemes = splitGraphemes(word);
        let splitAt = 0;
        for (; splitAt < graphemes.length; splitAt += 1) {
          const next = head + graphemes[splitAt];
          if (head && measureGhanshyamText(next, size) > maxWidth) break;
          head = next;
        }
        lines[boxIdx] = head;
        boxIdx += 1;
        const remainder = graphemes.slice(Math.max(1, splitAt)).join('');
        if (remainder) {
          words[wIdx] = remainder;
          wIdx -= 1;
        }
        break;
      }

      if (boxIdx >= widths.length) {
        const lastIdx = widths.length - 1;
        const rest = words.slice(wIdx).join(' ');
        lines[lastIdx] = lines[lastIdx] ? `${lines[lastIdx]} ${rest}` : rest;
        return { lines, overflow: true };
      }
    }

    if (current) {
      if (boxIdx < widths.length) {
        lines[boxIdx] = current;
      } else {
        const lastIdx = widths.length - 1;
        lines[lastIdx] = lines[lastIdx] ? `${lines[lastIdx]} ${current}` : current;
        return { lines, overflow: true };
      }
    }
  }

  return { lines, overflow: false };
}

/**
 * Lay out text sequentially across a fixed list of boxes with potentially
 * different widths (e.g. a narrow right-side blank continuing onto a wider
 * second underline). Keeps short inputs on the first line cleanly, and wraps
 * longer text onto subsequent boxes before shrinking below `singleLineMinSize`.
 */
export function fitGhanshyamContinuationLines(
  text,
  boxes,
  { maxSize = 12.5, minSize = 6.5, singleLineMinSize = 11.5, paddingX = 6 } = {}
) {
  const cleanText = String(text || '').trim();
  if (!cleanText || !Array.isArray(boxes) || boxes.length === 0) {
    return { lines: [], size: maxSize };
  }

  const widths = boxes.map((box) => Math.max(10, (box?.w || 0) - paddingX));
  const hasExplicitNewline = /\n/.test(cleanText.replace(/\r\n/g, '\n'));

  if (!hasExplicitNewline) {
    const singleLine = cleanText.replace(/\s+/g, ' ');
    for (let size = maxSize; size >= singleLineMinSize - 1e-6; size -= 0.25) {
      const rounded = Math.round(size * 100) / 100;
      if (measureGhanshyamText(singleLine, rounded) <= widths[0]) {
        return { lines: [singleLine], size: rounded };
      }
    }
  }

  let best = { lines: [cleanText], size: minSize };
  for (let size = maxSize; size >= minSize - 1e-6; size -= 0.25) {
    const rounded = Math.round(size * 100) / 100;
    const attempt = layoutWordsAcrossWidths(cleanText, widths, rounded);
    best = { lines: attempt.lines, size: rounded };
    if (!attempt.overflow) break;
  }

  return best;
}

/**
 * Pick a font size and line breaks so the whole value fits inside a table cell.
 * The returned `lineHeight` is also used by the preview, so the visual block is
 * identical on screen and in the exported PDF.
 */
export function fitGhanshyamBlock(
  text,
  boxWidth,
  boxHeight,
  { maxSize = 12.5, minSize = 7, lineHeightFactor = 1.18, paddingX = 6, paddingY = 4 } = {}
) {
  const width = Math.max(10, boxWidth - paddingX * 2);
  const height = Math.max(10, boxHeight - paddingY * 2);

  let size = maxSize;
  let lines = [];
  let lineHeight = size * lineHeightFactor;

  while (size >= minSize) {
    lines = wrapGhanshyamText(text, width, size);
    lineHeight = size * lineHeightFactor;
    if (lines.length * lineHeight <= height) break;
    size -= 0.25;
  }

  return {
    lines,
    size: Math.max(minSize, Math.round(size * 100) / 100),
    lineHeight,
  };
}
