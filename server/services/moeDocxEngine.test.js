import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { generateMoeDocx } from './moeDocxEngine.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

async function inspectDocx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p')).map((p) => {
    const tNodes = p.getElementsByTagNameNS(W_NS, 't');
    let text = '';
    for (let i = 0; i < tNodes.length; i += 1) {
      text += tNodes[i].textContent || '';
    }
    return text;
  });
  const docPrIds = Array.from(doc.getElementsByTagNameNS(WP_NS, 'docPr')).map((n) =>
    n.getAttribute('id')
  );
  return { paragraphs, fullText: paragraphs.join('\n'), docPrIds };
}

test('3 security providers and 3 borrowers show all 3 SP signatures, all 3 borrower photo blocks, and strictly 2 witnesses', async () => {
  const buf = await generateMoeDocx({
    schedule2: {
      securityProviders: [
        { id: 'sp-1', fullName: 'DHARMIK PANDAV' },
        { id: 'sp-2', fullName: 'CHANDRESH PANDAV,' },
        { id: 'sp-3', fullName: 'Bharatbhai pandav' },
      ],
    },
    schedule3: {
      borrowers: [
        { id: 'br-1', fullName: 'DHARMIK PANDAV' },
        { id: 'br-2', fullName: 'CHANDRESH PANDAV,' },
        { id: 'br-3', fullName: 'Bharatbhai pandav' },
      ],
    },
  });

  const { paragraphs, fullText } = await inspectDocx(buf);

  const sigIdx = paragraphs.findIndex((t) =>
    t.includes('Signature and name of the Security Provider depositing the title deeds')
  );
  const borrowerHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Borrower')
  );
  const bankHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Bank Officer')
  );

  assert.ok(sigIdx !== -1 && borrowerHeadingIdx > sigIdx && bankHeadingIdx > borrowerHeadingIdx);

  const sigSlice = paragraphs.slice(sigIdx, borrowerHeadingIdx).join('\n');
  assert.equal(sigSlice.includes('(1) DHARMIK PANDAV'), true);
  assert.equal(sigSlice.includes('(2) CHANDRESH PANDAV,'), true);
  assert.equal(sigSlice.includes('(3) Bharatbhai pandav'), true);
  assert.equal(sigSlice.includes('1.___________________________'), true);
  assert.equal(sigSlice.includes('2.___________________________'), true);
  assert.equal(sigSlice.includes('3.___________________________'), false);

  const borrowerSlice = paragraphs.slice(borrowerHeadingIdx, bankHeadingIdx).join('\n');
  assert.equal(borrowerSlice.includes('(1) DHARMIK PANDAV'), true);
  assert.equal(borrowerSlice.includes('(2) CHANDRESH PANDAV,'), true);
  assert.equal(borrowerSlice.includes('(3) Bharatbhai pandav'), true);
  assert.equal(fullText.includes('PREMSHANKAR LALMANI MAURYA'), false);
  assert.equal(fullText.includes('HEMADEVI PREMSHANKAR MAURYA'), false);
});

test('1 security provider with different borrower name still prints security provider in photo block and preserves 2 witnesses', async () => {
  const buf = await generateMoeDocx({
    schedule2: {
      securityProviders: [{ id: 'sp-1', fullName: 'SOLO PROVIDER' }],
    },
    schedule3: {
      borrowers: [
        { id: 'br-1', fullName: 'DIFFERENT BORROWER' },
        { id: 'br-2', fullName: 'SECOND BORROWER' },
      ],
    },
  });

  const { paragraphs } = await inspectDocx(buf);
  const sigIdx = paragraphs.findIndex((t) =>
    t.includes('Signature and name of the Security Provider depositing the title deeds')
  );
  const borrowerHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Borrower')
  );
  const bankHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Bank Officer')
  );

  const sigSlice = paragraphs.slice(sigIdx, borrowerHeadingIdx).join('\n');
  assert.equal(sigSlice.includes('(1) SOLO PROVIDER'), true);
  assert.equal(sigSlice.includes('(2)'), false);
  assert.equal(sigSlice.includes('1.___________________________'), true);
  assert.equal(sigSlice.includes('2.___________________________'), true);

  const borrowerSlice = paragraphs.slice(borrowerHeadingIdx, bankHeadingIdx).join('\n');
  assert.equal(borrowerSlice.includes('(1) SOLO PROVIDER'), true);
  assert.equal(borrowerSlice.includes('DIFFERENT BORROWER'), false);
  assert.equal(borrowerSlice.includes('(2)'), false);
});

test('3 security providers with 2 borrowers renders all 3 security providers in photo block with unique drawing IDs and 2 witnesses', async () => {
  const buf = await generateMoeDocx({
    schedule2: {
      securityProviders: [
        { id: 'sp-1', fullName: 'SP ONE' },
        { id: 'sp-2', fullName: 'SP TWO' },
        { id: 'sp-3', fullName: 'SP THREE' },
      ],
    },
    schedule3: {
      borrowers: [
        { id: 'br-1', fullName: 'BORROWER ONE' },
        { id: 'br-2', fullName: 'BORROWER TWO' },
      ],
    },
  });

  const { paragraphs, docPrIds } = await inspectDocx(buf);
  const sigIdx = paragraphs.findIndex((t) =>
    t.includes('Signature and name of the Security Provider depositing the title deeds')
  );
  const borrowerHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Borrower')
  );
  const bankHeadingIdx = paragraphs.findIndex((t) =>
    t.includes('Photo, Signature & Thumb Impression of Bank Officer')
  );

  const sigSlice = paragraphs.slice(sigIdx, borrowerHeadingIdx).join('\n');
  assert.equal(sigSlice.includes('(1) SP ONE'), true);
  assert.equal(sigSlice.includes('(2) SP TWO'), true);
  assert.equal(sigSlice.includes('(3) SP THREE'), true);
  assert.equal(sigSlice.includes('1.___________________________'), true);
  assert.equal(sigSlice.includes('2.___________________________'), true);
  assert.equal(sigSlice.includes('3.___________________________'), false);

  const borrowerSlice = paragraphs.slice(borrowerHeadingIdx, bankHeadingIdx).join('\n');
  assert.equal(borrowerSlice.includes('(1) SP ONE'), true);
  assert.equal(borrowerSlice.includes('(2) SP TWO'), true);
  assert.equal(borrowerSlice.includes('(3) SP THREE'), true);
  assert.equal(borrowerSlice.includes('BORROWER ONE'), false);
  assert.equal(new Set(docPrIds).size, docPrIds.length, 'Every drawing box should have a unique docPr id');
});
