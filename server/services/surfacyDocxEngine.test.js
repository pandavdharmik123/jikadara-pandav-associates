import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { generateSurfacyDocx } from './surfacyDocxEngine.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

async function extractParagraphTexts(docxBuffer) {
  const zip = await JSZip.loadAsync(docxBuffer);
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const ps = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
  return ps.map((p) => {
    const tNodes = p.getElementsByTagNameNS(W_NS, 't');
    let text = '';
    for (let i = 0; i < tNodes.length; i += 1) {
      text += tNodes[i].textContent || '';
    }
    return text;
  });
}

test('formerInstitutionName appears exactly once per institution mention (no duplicated suffix)', async () => {
  const buf = await generateSurfacyDocx({
    applicant: {
      institutionName: 'Aavas Financiers Limited',
      formerInstitutionName: 'AU Housing Finance Limited',
    },
  });

  const texts = await extractParagraphTexts(buf);
  const joined = texts.join('\n');

  assert.equal(joined.includes(')known As'), false, 'Should never duplicate "known As ..."');
  assert.equal(
    texts.some((t) => t.trim() === 'known As AU Housing Finance Limited)'),
    false,
    'Split Affidavit second line should be removed cleanly'
  );

  const expected = 'Aavas Financiers Limited (Formerly known As AU Housing Finance Limited)';
  const matchingParagraphs = texts.filter((t) => t.includes(expected));
  assert.equal(matchingParagraphs.length, 7, 'All 7 institution header/body mentions should render cleanly');
});

test('custom formerInstitutionName replaces all mentions without leaving AU Housing leftovers', async () => {
  const buf = await generateSurfacyDocx({
    applicant: {
      institutionName: 'Aavas Financiers Limited',
      formerInstitutionName: 'Custom Housing Ltd',
    },
  });

  const texts = await extractParagraphTexts(buf);
  const joined = texts.join('\n');

  assert.equal(joined.includes('AU Housing Finance Limited'), false);
  assert.equal(
    texts.filter((t) => t.includes('Aavas Financiers Limited (Formerly known As Custom Housing Ltd)')).length,
    7
  );
});

test('blank formerInstitutionName omits parenthetical "(Formerly known As ...)" cleanly everywhere', async () => {
  const buf = await generateSurfacyDocx({
    applicant: {
      institutionName: 'Aavas Financiers Limited',
      formerInstitutionName: '',
    },
  });

  const texts = await extractParagraphTexts(buf);
  const joined = texts.join('\n');

  assert.equal(joined.includes('Formerly known'), false);
  assert.equal(joined.includes('AU Housing Finance Limited'), false);
});
