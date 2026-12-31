import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import dayjs from 'dayjs';
import {
  buildMoePropertySegments,
  buildTitleDocumentDescription,
  buildTitleDocumentSegments,
  formatIndianAmount,
  numberToIndianRupeesWords,
} from '../config/moeTemplates.js';
import {
  getFacilityByName,
  getSanctionRefByFacilityName,
  normalizeFacilityAgreementGroup,
  normalizeSanctionLetterGroup,
} from '../config/moeFacilities.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATES_DIR = path.resolve(__dirname, '../templates/moe');
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC_NS = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

function toRoman(num) {
  const map = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let n = num;
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out || String(num);
}

function formatDateDDMMYYYY(val, fallback = '') {
  if (!val) return fallback;
  const d = dayjs(val);
  return d.isValid() ? d.format('DD-MM-YYYY') : String(val);
}

function getParagraphText(pNode) {
  const tNodes = pNode.getElementsByTagNameNS(W_NS, 't');
  let text = '';
  for (let i = 0; i < tNodes.length; i += 1) {
    text += tNodes[i].textContent || '';
  }
  return text;
}

function replaceInParagraph(pNode, searchValue, replaceValue, { all = true, bold = false } = {}) {
  if (!searchValue) return false;
  let replacedAny = false;
  let safety = 0;
  let searchFrom = 0;

  while (safety < 20) {
    safety += 1;
    const tNodes = [];
    const allT = pNode.getElementsByTagNameNS(W_NS, 't');
    let fullText = '';
    for (let i = 0; i < allT.length; i += 1) {
      const node = allT[i];
      const txt = node.textContent || '';
      tNodes.push({ node, start: fullText.length, end: fullText.length + txt.length, text: txt });
      fullText += txt;
    }

    const matchIdx = fullText.indexOf(searchValue, searchFrom);
    if (matchIdx === -1) break;

    const matchEnd = matchIdx + searchValue.length;
    replacedAny = true;
    let inserted = false;

    for (const item of tNodes) {
      if (item.end <= matchIdx || item.start >= matchEnd) continue;
      const localStart = Math.max(0, matchIdx - item.start);
      const localEnd = Math.min(item.text.length, matchEnd - item.start);
      const prefix = item.text.slice(0, localStart);
      const suffix = item.text.slice(localEnd);

      const parentRun = item.node.parentNode;
      if (bold && parentRun && parentRun.nodeType === 1 && parentRun.localName === 'r' && parentRun.parentNode) {
        const docOwner = pNode.ownerDocument;
        const origRPr = Array.from(parentRun.childNodes).find(
          (ch) => ch.nodeType === 1 && ch.localName === 'rPr'
        );
        const buildRun = (txt, makeBold) => {
          const r = docOwner.createElementNS(W_NS, 'w:r');
          const rPr = origRPr ? origRPr.cloneNode(true) : docOwner.createElementNS(W_NS, 'w:rPr');
          if (makeBold) {
            Array.from(rPr.childNodes).forEach((ch) => {
              if (ch.nodeType === 1 && (ch.localName === 'b' || ch.localName === 'bCs')) {
                rPr.removeChild(ch);
              }
            });
            const bEl = docOwner.createElementNS(W_NS, 'w:b');
            bEl.setAttribute('w:val', '1');
            const bCsEl = docOwner.createElementNS(W_NS, 'w:bCs');
            bCsEl.setAttribute('w:val', '1');
            rPr.insertBefore(bCsEl, rPr.firstChild);
            rPr.insertBefore(bEl, rPr.firstChild);
          }
          if (rPr.childNodes.length > 0) r.appendChild(rPr);
          const tEl = docOwner.createElementNS(W_NS, 'w:t');
          tEl.setAttribute('xml:space', 'preserve');
          tEl.textContent = txt;
          r.appendChild(tEl);
          return r;
        };

        const runParent = parentRun.parentNode;
        if (prefix) runParent.insertBefore(buildRun(prefix, false), parentRun);
        if (!inserted) {
          runParent.insertBefore(buildRun(replaceValue, true), parentRun);
          inserted = true;
        }
        if (suffix) runParent.insertBefore(buildRun(suffix, false), parentRun);
        parentRun.removeChild(item.node);
        const hasRemainingContent = Array.from(parentRun.childNodes).some(
          (ch) => ch.nodeType === 1 && ch.localName !== 'rPr'
        );
        if (!hasRemainingContent) runParent.removeChild(parentRun);
      } else if (!inserted) {
        item.node.textContent = `${prefix}${replaceValue}${suffix}`;
        item.node.setAttribute('xml:space', 'preserve');
        inserted = true;
      } else {
        item.node.textContent = `${prefix}${suffix}`;
      }
    }

    if (!all) break;
    searchFrom = matchIdx + replaceValue.length;
  }

  return replacedAny;
}

function setParagraphSingleText(doc, pNode, newText) {
  const runs = Array.from(pNode.getElementsByTagNameNS(W_NS, 'r'));
  let templateRpr = null;
  for (const r of runs) {
    const rpr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (rpr) {
      templateRpr = rpr.cloneNode(true);
      break;
    }
  }
  for (const r of runs) {
    if (r.parentNode === pNode) {
      pNode.removeChild(r);
    }
  }
  const newR = doc.createElementNS(W_NS, 'w:r');
  if (templateRpr) newR.appendChild(templateRpr);
  const newT = doc.createElementNS(W_NS, 'w:t');
  newT.setAttribute('xml:space', 'preserve');
  newT.textContent = newText;
  newR.appendChild(newT);
  pNode.appendChild(newR);
}

function setParagraphStyledRuns(doc, pNode, segments = []) {
  const runs = Array.from(pNode.getElementsByTagNameNS(W_NS, 'r'));
  let templateRpr = null;
  for (const r of runs) {
    const rpr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (rpr) {
      templateRpr = rpr.cloneNode(true);
      break;
    }
  }
  for (const r of runs) {
    if (r.parentNode === pNode) {
      pNode.removeChild(r);
    }
  }

  const merged = [];
  for (const seg of segments) {
    if (!seg?.text) continue;
    const isBold = Boolean(seg.bold);
    const prev = merged[merged.length - 1];
    if (prev && prev.bold === isBold) {
      prev.text += seg.text;
    } else {
      merged.push({ text: seg.text, bold: isBold });
    }
  }

  for (const seg of merged) {
    const newR = doc.createElementNS(W_NS, 'w:r');
    const rPr = templateRpr ? templateRpr.cloneNode(true) : doc.createElementNS(W_NS, 'w:rPr');
    Array.from(rPr.childNodes).forEach((ch) => {
      if (ch.nodeType === 1 && (ch.localName === 'b' || ch.localName === 'bCs')) {
        rPr.removeChild(ch);
      }
    });
    const bEl = doc.createElementNS(W_NS, 'w:b');
    bEl.setAttribute('w:val', seg.bold ? '1' : '0');
    const bCsEl = doc.createElementNS(W_NS, 'w:bCs');
    bCsEl.setAttribute('w:val', seg.bold ? '1' : '0');
    rPr.insertBefore(bCsEl, rPr.firstChild);
    rPr.insertBefore(bEl, rPr.firstChild);

    newR.appendChild(rPr);
    const newT = doc.createElementNS(W_NS, 'w:t');
    newT.setAttribute('xml:space', 'preserve');
    newT.textContent = seg.text;
    newR.appendChild(newT);
    pNode.appendChild(newR);
  }
}

function setCellParagraphLines(doc, tcNode, lines) {
  const existingPs = Array.from(tcNode.childNodes).filter((c) => c.nodeType === 1 && c.localName === 'p');
  if (existingPs.length === 0) return;
  const tplP = existingPs[0].cloneNode(true);
  for (const p of existingPs) {
    tcNode.removeChild(p);
  }
  const list = lines && lines.length > 0 ? lines : [''];
  for (const line of list) {
    const p = tplP.cloneNode(true);
    if (Array.isArray(line)) {
      setParagraphStyledRuns(doc, p, line);
    } else {
      setParagraphSingleText(doc, p, line);
    }
    tcNode.appendChild(p);
  }
}

function getRowCells(trNode) {
  const cells = [];
  for (let i = 0; i < trNode.childNodes.length; i += 1) {
    const ch = trNode.childNodes[i];
    if (ch.nodeType === 1 && ch.localName === 'tc') cells.push(ch);
  }
  return cells;
}

function getTableRows(tblNode) {
  const rows = [];
  for (let i = 0; i < tblNode.childNodes.length; i += 1) {
    const ch = tblNode.childNodes[i];
    if (ch.nodeType === 1 && ch.localName === 'tr') rows.push(ch);
  }
  return rows;
}

function getOrCreateFirstChild(doc, parentNode, tagName, localName) {
  for (let i = 0; i < parentNode.childNodes.length; i += 1) {
    const ch = parentNode.childNodes[i];
    if (ch.nodeType === 1 && ch.localName === localName) return ch;
  }
  const el = doc.createElementNS(W_NS, tagName);
  if (parentNode.firstChild) parentNode.insertBefore(el, parentNode.firstChild);
  else parentNode.appendChild(el);
  return el;
}

function setCellVerticalMerge(doc, tcNode, mode) {
  if (!tcNode) return;
  const tcPr = getOrCreateFirstChild(doc, tcNode, 'w:tcPr', 'tcPr');
  const existing = Array.from(tcPr.childNodes).filter(
    (ch) => ch.nodeType === 1 && ch.localName === 'vMerge'
  );
  for (const node of existing) tcPr.removeChild(node);

  if (mode === 'restart' || mode === 'continue') {
    const vMerge = doc.createElementNS(W_NS, 'w:vMerge');
    if (mode === 'restart') {
      vMerge.setAttribute('w:val', 'restart');
    }
    tcPr.appendChild(vMerge);
  }
}

function stripCellNumbering(tcNode) {
  if (!tcNode) return;
  const numPrs = Array.from(tcNode.getElementsByTagNameNS(W_NS, 'numPr'));
  for (const numPr of numPrs) {
    numPr.parentNode?.removeChild(numPr);
  }
}

function ensureRowCantSplit(doc, trNode) {
  if (!trNode) return;
  const trPr = getOrCreateFirstChild(doc, trNode, 'w:trPr', 'trPr');
  const hasCantSplit = Array.from(trPr.childNodes).some(
    (ch) => ch.nodeType === 1 && ch.localName === 'cantSplit'
  );
  if (!hasCantSplit) {
    trPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
  }
}

function ensureTableCellPadding(doc, tblNode, { top = 70, left = 140, bottom = 70, right = 140 } = {}) {
  if (!tblNode) return;
  const tblPr = getOrCreateFirstChild(doc, tblNode, 'w:tblPr', 'tblPr');
  Array.from(tblPr.childNodes).forEach((ch) => {
    if (ch.nodeType === 1 && ch.localName === 'tblCellMar') {
      tblPr.removeChild(ch);
    }
  });

  const tblCellMar = doc.createElementNS(W_NS, 'w:tblCellMar');
  [
    ['top', top],
    ['left', left],
    ['bottom', bottom],
    ['right', right],
  ].forEach(([side, val]) => {
    const el = doc.createElementNS(W_NS, `w:${side}`);
    el.setAttribute('w:w', String(val));
    el.setAttribute('w:type', 'dxa');
    tblCellMar.appendChild(el);
  });

  const anchor = Array.from(tblPr.childNodes).find(
    (ch) => ch.nodeType === 1 && ['tblLook', 'tblCaption', 'tblDescription', 'tblPrChange'].includes(ch.localName)
  );
  if (anchor) {
    tblPr.insertBefore(tblCellMar, anchor);
  } else {
    tblPr.appendChild(tblCellMar);
  }
}

function setRowKeepNext(doc, trNode) {
  if (!trNode) return;
  const cells = getRowCells(trNode);
  for (const cell of cells) {
    const ps = Array.from(cell.childNodes).filter((c) => c.nodeType === 1 && c.localName === 'p');
    const lastP = ps[ps.length - 1];
    if (!lastP) continue;
    const pPr = getOrCreateFirstChild(doc, lastP, 'w:pPr', 'pPr');
    const hasKeepNext = Array.from(pPr.childNodes).some(
      (ch) => ch.nodeType === 1 && ch.localName === 'keepNext'
    );
    if (!hasKeepNext) {
      pPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
    }
  }
}

function formatPartyLineSegments(parties = [], { includeBusinessAddress = false, businessAddress = '' } = {}) {
  const lines = [];
  const list = parties.length > 0 ? parties : [{ fullName: '[Party Name]', age: 'Adult', residentialAddress: '' }];
  list.forEach((p, idx) => {
    lines.push([{ text: `(${idx + 1}) ${(p.fullName || '[Party Name]').trim()}`, bold: true }]);
    const addr = (p.residentialAddress || p.address || '').trim();
    const age = (p.age || 'Adult').trim();
    lines.push([{ text: `Age About ${age}, Residing at : ${addr}`, bold: false }]);
  });
  if (includeBusinessAddress && businessAddress?.trim()) {
    lines.push([{ text: `Business Address : ${businessAddress.trim()}`, bold: false }]);
  }
  return lines;
}

const DEFAULT_DOC_FONT = 'Times New Roman';

function applyTimesNewRomanAttrs(rFontsEl) {
  [
    'w:asciiTheme', 'asciiTheme',
    'w:hAnsiTheme', 'hAnsiTheme',
    'w:eastAsiaTheme', 'eastAsiaTheme',
    'w:cstheme', 'cstheme',
  ].forEach((attr) => {
    if (rFontsEl.hasAttribute(attr)) rFontsEl.removeAttribute(attr);
  });
  rFontsEl.setAttribute('w:ascii', DEFAULT_DOC_FONT);
  rFontsEl.setAttribute('w:hAnsi', DEFAULT_DOC_FONT);
  rFontsEl.setAttribute('w:eastAsia', DEFAULT_DOC_FONT);
  rFontsEl.setAttribute('w:cs', DEFAULT_DOC_FONT);
}

function ensureRFontsInRPr(xmlDoc, rPrNode) {
  if (!rPrNode) return;
  let rFonts = Array.from(rPrNode.childNodes).find(
    (ch) => ch.nodeType === 1 && ch.localName === 'rFonts'
  );
  if (!rFonts) {
    rFonts = xmlDoc.createElementNS(W_NS, 'w:rFonts');
    const rStyle = Array.from(rPrNode.childNodes).find(
      (ch) => ch.nodeType === 1 && ch.localName === 'rStyle'
    );
    if (rStyle && rStyle.nextSibling) {
      rPrNode.insertBefore(rFonts, rStyle.nextSibling);
    } else if (rStyle) {
      rPrNode.appendChild(rFonts);
    } else if (rPrNode.firstChild) {
      rPrNode.insertBefore(rFonts, rPrNode.firstChild);
    } else {
      rPrNode.appendChild(rFonts);
    }
  }
  applyTimesNewRomanAttrs(rFonts);
}

function isBulletSymbolRFonts(rFontsEl) {
  const ascii = (rFontsEl.getAttribute('w:ascii') || rFontsEl.getAttribute('ascii') || '').toLowerCase();
  if (ascii !== 'symbol' && ascii !== 'wingdings') return false;
  let cur = rFontsEl.parentNode;
  while (cur) {
    if (cur.nodeType === 1 && cur.localName === 'lvl') {
      const numFmt = Array.from(cur.childNodes).find((c) => c.nodeType === 1 && c.localName === 'numFmt');
      const val = numFmt?.getAttribute('w:val') || numFmt?.getAttribute('val');
      return val === 'bullet';
    }
    cur = cur.parentNode;
  }
  return false;
}

function enforceTimesNewRomanInXmlDoc(xmlDoc, { ensureOnRuns = true, preserveBulletFonts = false } = {}) {
  const existingRFonts = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, 'rFonts'));
  for (const rFonts of existingRFonts) {
    if (preserveBulletFonts && isBulletSymbolRFonts(rFonts)) continue;
    applyTimesNewRomanAttrs(rFonts);
  }

  const rPrList = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, 'rPr'));
  for (const rPr of rPrList) {
    const parentName = rPr.parentNode?.localName;
    if (parentName === 'rPrDefault' || parentName === 'style' || parentName === 'pPr' || (ensureOnRuns && parentName === 'r')) {
      ensureRFontsInRPr(xmlDoc, rPr);
    }
  }

  if (ensureOnRuns) {
    const runs = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, 'r'));
    for (const r of runs) {
      const rPr = getOrCreateFirstChild(xmlDoc, r, 'w:rPr', 'rPr');
      ensureRFontsInRPr(xmlDoc, rPr);
    }
  }
}

async function normalizePackageFontsToTimesNewRoman(zip, parser, serializer) {
  const targetFiles = Object.keys(zip.files).filter((name) =>
    /^word\/(styles|numbering|header\d+|footer\d+|footnotes|endnotes)\.xml$/i.test(name)
  );

  for (const fileName of targetFiles) {
    const xmlStr = await zip.file(fileName).async('string');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const isNumbering = /numbering\.xml$/i.test(fileName);
    enforceTimesNewRomanInXmlDoc(xmlDoc, {
      ensureOnRuns: !isNumbering,
      preserveBulletFonts: isNumbering,
    });
    zip.file(fileName, serializer.serializeToString(xmlDoc));
  }

  const themeFile = zip.file('word/theme/theme1.xml');
  if (themeFile) {
    const themeDoc = parser.parseFromString(await themeFile.async('string'), 'application/xml');
    ['majorFont', 'minorFont'].forEach((groupName) => {
      const groups = Array.from(themeDoc.getElementsByTagNameNS(A_NS, groupName));
      groups.forEach((grp) => {
        ['latin', 'ea', 'cs'].forEach((childName) => {
          const nodes = Array.from(grp.getElementsByTagNameNS(A_NS, childName));
          nodes.forEach((n) => n.setAttribute('typeface', DEFAULT_DOC_FONT));
        });
      });
    });
    zip.file('word/theme/theme1.xml', serializer.serializeToString(themeDoc));
  }
}

async function addEmbeddedImageParagraph(zip, relsDoc, contentTypesDoc, doc, pNode, dataUrl, widthPx = 115, heightPx = 125, counterRef) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return;

  const extRaw = match[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const base64Data = match[2];
  const imgBuf = Buffer.from(base64Data, 'base64');

  counterRef.count += 1;
  const imgId = counterRef.count;
  const mediaName = `moe_media_${imgId}.${ext}`;
  const rId = `rIdMoeImg${imgId}`;

  zip.file(`word/media/${mediaName}`, imgBuf);

  // Add relationship
  const relsRoot = relsDoc.documentElement;
  const relEl = relsDoc.createElementNS('http://schemas.openxmlformats.org/package/2006/relationships', 'Relationship');
  relEl.setAttribute('Id', rId);
  relEl.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image');
  relEl.setAttribute('Target', `media/${mediaName}`);
  relsRoot.appendChild(relEl);

  // Ensure Content_Types has extension
  const ctRoot = contentTypesDoc.documentElement;
  const defaults = Array.from(ctRoot.getElementsByTagName('Default'));
  if (!defaults.some((d) => d.getAttribute('Extension')?.toLowerCase() === ext)) {
    const def = contentTypesDoc.createElement('Default');
    def.setAttribute('Extension', ext);
    def.setAttribute('ContentType', ext === 'png' ? 'image/png' : 'image/jpeg');
    ctRoot.appendChild(def);
  }

  // Replace existing runs in pNode with an inline DrawingML image
  const runs = Array.from(pNode.getElementsByTagNameNS(W_NS, 'r'));
  for (const r of runs) {
    if (r.parentNode === pNode) pNode.removeChild(r);
  }

  const cx = Math.round(widthPx * 9525);
  const cy = Math.round(heightPx * 9525);
  const drawingXml = `
    <w:r xmlns:w="${W_NS}" xmlns:wp="${WP_NS}" xmlns:a="${A_NS}" xmlns:pic="${PIC_NS}" xmlns:r="${R_NS}">
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:docPr id="${1000 + imgId}" name="MOE_Image_${imgId}"/>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic>
                <pic:nvPicPr>
                  <pic:cNvPr id="${1000 + imgId}" name="${mediaName}"/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="${rId}"/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>
  `;
  const rDoc = new DOMParser().parseFromString(drawingXml, 'application/xml');
  const importedRun = doc.importNode(rDoc.documentElement, true);
  pNode.appendChild(importedRun);
}

/**
 * Generate a finalized MOE DOCX buffer from the master template + centralized formData.
 */
export async function generateMoeDocx(formData = {}, templateFileName = 'registered-moe-axis-first-deposit.docx') {
  const templatePath = path.join(TEMPLATES_DIR, templateFileName);
  const templateBytes = await fs.readFile(templatePath);
  const zip = await JSZip.loadAsync(templateBytes);

  const parser = new DOMParser();
  const doc = parser.parseFromString(await zip.file('word/document.xml').async('string'), 'application/xml');
  const relsDoc = parser.parseFromString(await zip.file('word/_rels/document.xml.rels').async('string'), 'application/xml');
  const contentTypesDoc = parser.parseFromString(await zip.file('[Content_Types].xml').async('string'), 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];

  const s1 = formData.schedule1 || {};
  const s2 = formData.schedule2 || {};
  const s3 = formData.schedule3 || {};
  const s4 = formData.schedule4 || {};
  const s5 = formData.schedule5 || {};
  const s6 = formData.schedule6 || {};
  const clauses = formData.conditionalClauses || {};
  const execution = formData.execution || {};

  const depositPlace = (s1.depositPlace || 'SURAT').trim();
  const depositDateFormatted = formatDateDDMMYYYY(s1.depositDate, '__-__-____');
  const bankName = (s1.bankName || 'Axis Bank Limited').trim();
  const bankShortName = (s1.bankShortName || bankName).trim();
  const bankRegOffice = (s1.bankRegisteredOffice || '').trim();
  const bankBranchAddress = (s1.bankBranchAddress || '').trim();
  const officerName = (s1.authorizedOfficerName || '').trim();
  const officerDesignation = (s1.authorizedOfficerDesignation || 'Manager').trim();
  const officerFull = officerName ? `${officerName} - ${officerDesignation}` : `[Authorized Officer] - ${officerDesignation}`;

  const securityProviders = Array.isArray(s2.securityProviders) ? s2.securityProviders : [];
  const borrowers = Array.isArray(s3.borrowers) ? s3.borrowers : [];
  const facilityAgreements = Array.isArray(s3.facilityAgreements) ? s3.facilityAgreements : [];
  const sanctionLetters = Array.isArray(s3.sanctionLetters) ? s3.sanctionLetters : [];
  const facilities = Array.isArray(s3.facilities) ? s3.facilities : [];
  const titleDocs = Array.isArray(s4.titleDocuments) ? s4.titleDocuments : [];
  const properties = Array.isArray(s5.properties) ? s5.properties : [];
  const existingCharges = Array.isArray(s6.existingCharges) ? s6.existingCharges : [];

  // 1. Main Memorandum paragraphs & Conditional Clauses
  const allParagraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
  for (const p of allParagraphs) {
    const txt = getParagraphText(p);
    if (!txt) continue;

    if (txt.includes('Axis Bank Limited, a company incorporated')) {
      replaceInParagraph(p, 'Axis Bank Limited', bankName, { bold: true });
      const defaultRegOffice =
        '‘Trishul’, 3rd Floor, Opposite Samartheshwar Temple, Law Garden, Ellis Bridge, Ahmedabad – 380 006';
      replaceInParagraph(p, defaultRegOffice, bankRegOffice || defaultRegOffice, { bold: true });
    }

    // Conditional Section 180(1)(a) Companies Act clause
    if (txt.includes('Section 180(1) (a) of the Companies Act, 2013')) {
      if (clauses.sec180_companies_act === 'NOT_APPLICABLE') {
        if (p.parentNode === body) body.removeChild(p);
      }
    }
  }

  // 2. Tables: Schedule I, Schedule II, Schedule III
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  for (const tbl of tables) {
    ensureTableCellPadding(doc, tbl);
    const rows = getTableRows(tbl);
    if (rows.length === 0) continue;
    const headerTxt = getParagraphText(rows[0]);

    // Schedule I (Place, Date, Branch Address, Officer)
    if (headerTxt.includes('Particulars') && headerTxt.includes('Details')) {
      if (rows[1]) setCellParagraphLines(doc, getRowCells(rows[1])[2], [[{ text: depositPlace, bold: true }]]);
      if (rows[2]) setCellParagraphLines(doc, getRowCells(rows[2])[2], [[{ text: depositDateFormatted, bold: true }]]);
      if (rows[3]) setCellParagraphLines(doc, getRowCells(rows[3])[2], [[{ text: bankBranchAddress, bold: true }]]);
      if (rows[4]) setCellParagraphLines(doc, getRowCells(rows[4])[2], [[{ text: officerFull, bold: true }]]);
    }

    // Schedule II (Security Provider(s) & Authorized Person)
    if (headerTxt.includes('Title') && headerTxt.includes('Details')) {
      if (rows[1]) {
        setCellParagraphLines(doc, getRowCells(rows[1])[2], formatPartyLineSegments(securityProviders));
      }
      if (rows[2]) {
        const authPersonLines = s2.hasAuthorizedPerson === 'Yes'
          ? [
              [
                { text: (s2.authorizedPersonName || '').trim(), bold: true },
                ...(s2.authorizedPersonAge
                  ? [{ text: `, Age About ${String(s2.authorizedPersonAge).trim()}`, bold: false }]
                  : []),
              ].filter((seg) => seg.text),
              ...(s2.authorizedPersonAddress?.trim()
                ? [[{ text: `Residing at : ${s2.authorizedPersonAddress.trim()}`, bold: false }]]
                : []),
            ].filter((lineSegs) => lineSegs.length > 0)
          : ['NA'];
        setCellParagraphLines(doc, getRowCells(rows[2])[2], authPersonLines.length ? authPersonLines : ['NA']);
      }
      if (rows[3]) {
        let authDetailsLines = ['NA'];
        if (s2.hasAuthorizedPerson === 'Yes') {
          const line1 = [];
          const pushComma = () => {
            if (line1.length > 0) line1.push({ text: ', ', bold: false });
          };
          if (s2.authorizationType && s2.authorizationType !== 'NA') {
            line1.push({ text: String(s2.authorizationType).trim(), bold: true });
          }
          if (s2.poaNumber) {
            pushComma();
            line1.push({ text: 'POA No. ', bold: false }, { text: String(s2.poaNumber).trim(), bold: true });
          }
          if (s2.poaDate) {
            pushComma();
            line1.push({ text: 'dated ', bold: false }, { text: formatDateDDMMYYYY(s2.poaDate), bold: true });
          }
          if (s2.resolutionNumber) {
            pushComma();
            line1.push({ text: 'Resolution No. ', bold: false }, { text: String(s2.resolutionNumber).trim(), bold: true });
          }
          if (s2.resolutionDate) {
            pushComma();
            line1.push({ text: 'dated ', bold: false }, { text: formatDateDDMMYYYY(s2.resolutionDate), bold: true });
          }
          const lines = [];
          if (line1.length > 0) lines.push(line1);
          if (s2.authorizationDetails && s2.authorizationDetails !== 'NA') {
            lines.push([{ text: s2.authorizationDetails.trim(), bold: true }]);
          }
          if (lines.length > 0) authDetailsLines = lines;
        }
        setCellParagraphLines(doc, getRowCells(rows[3])[2], authDetailsLines);
      }
    }

    // Schedule III (Borrowers, Facility Agreements, Sanction Letters, Facilities, Total, Clearances, Ranking)
    if (headerTxt.includes('S.No.') && headerTxt.includes('Terms')) {
      const bizAddr = borrowers.map((b) => b.businessAddress || b.registeredOfficeAddress || b.principalPlaceOfBusiness).find((x) => x?.trim()) || '';
      if (rows[1]) {
        setCellParagraphLines(doc, getRowCells(rows[1])[2], formatPartyLineSegments(borrowers));
      }
      if (rows[2]) {
        setCellParagraphLines(
          doc,
          getRowCells(rows[2])[2],
          formatPartyLineSegments(borrowers, { includeBusinessAddress: true, businessAddress: bizAddr })
        );
      }

      // Dynamic Facility Agreement rows (template rows 3 [restart] & 4 [continue] -> anchor at row 5)
      const faRestartTpl = rows[3].cloneNode(true);
      const faContinueTpl = rows[4].cloneNode(true);
      const slAnchor = rows[5];
      tbl.removeChild(rows[3]);
      tbl.removeChild(rows[4]);

      const faGroups = (facilityAgreements.length ? facilityAgreements : [{}]).map((fa, idx) =>
        normalizeFacilityAgreementGroup(fa, idx, depositPlace)
      );

      let isFirstFaSectionRow = true;
      const flatFaDetails = [];
      faGroups.forEach((faGroup) => {
        const details = faGroup.details.length ? faGroup.details : [{}];
        details.forEach((det) => {
          flatFaDetails.push({ faGroup, det });
        });
      });

      flatFaDetails.forEach(({ faGroup, det }, rowIdx) => {
        const r = (isFirstFaSectionRow ? faRestartTpl : faContinueTpl).cloneNode(true);
        const cells = getRowCells(r);

        if (isFirstFaSectionRow) {
          setCellVerticalMerge(doc, cells[0], 'restart');
          setCellVerticalMerge(doc, cells[1], 'restart');
          setCellParagraphLines(doc, cells[1], ['Description of the Facility Agreement(s)']);
        } else {
          setCellVerticalMerge(doc, cells[0], 'continue');
          stripCellNumbering(cells[0]);
          setCellVerticalMerge(doc, cells[1], 'continue');
          setCellParagraphLines(doc, cells[1], ['']);
        }

        const d = det.executionDate ? dayjs(det.executionDate) : null;
        const hasValidDate = Boolean(d && d.isValid());
        const facLabel = (det.facilityName || faGroup.facilityName || 'FACILITY').trim();
        const agreementType = (det.agreementType || 'Facility Agreement').trim();
        const execPlace = (det.executionPlace || depositPlace).trim();
        const borrowerRefs = (det.borrowerReferences || 'the Borrower and the Bank').trim();
        const faSegments = (det.agreementDescription || '').trim()
          ? [{ text: det.agreementDescription.trim(), bold: true }]
          : [
              { text: 'The ', bold: false },
              { text: facLabel, bold: true },
              { text: ' ', bold: false },
              { text: agreementType, bold: agreementType !== 'Facility Agreement' },
              { text: ' executed on ', bold: false },
              ...(hasValidDate
                ? [
                    { text: 'the ', bold: false },
                    { text: d.format('DD'), bold: true },
                    { text: ' day of ', bold: false },
                    { text: d.format('MMMM, YYYY'), bold: true },
                  ]
                : [{ text: 'the ____ day of ________, ____', bold: false }]),
              { text: ' at ', bold: false },
              { text: execPlace, bold: true },
              { text: ', by and among ', bold: false },
              { text: borrowerRefs, bold: borrowerRefs !== 'the Borrower and the Bank' },
              { text: '.', bold: false },
            ];
        setCellParagraphLines(doc, cells[2], [faSegments]);

        ensureRowCantSplit(doc, r);
        if (rowIdx < flatFaDetails.length - 1 && flatFaDetails.length <= 8) {
          setRowKeepNext(doc, r);
        }

        tbl.insertBefore(r, slAnchor);
        isFirstFaSectionRow = false;
      });

      // Dynamic Sanction Letter rows (template rows 5 [restart] & 6 [continue] -> anchor at row 7)
      const slRestartTpl = rows[5].cloneNode(true);
      const slContinueTpl = rows[6].cloneNode(true);
      const facHeaderAnchor = rows[7];
      tbl.removeChild(rows[5]);
      tbl.removeChild(rows[6]);

      const slGroups = (sanctionLetters.length ? sanctionLetters : [{}]).map((sl, idx) =>
        normalizeSanctionLetterGroup(sl, idx)
      );

      let isFirstSlSectionRow = true;
      const flatSlDetails = [];
      slGroups.forEach((slGroup) => {
        const details = slGroup.details.length ? slGroup.details : [{}];
        details.forEach((det) => {
          flatSlDetails.push({ slGroup, det });
        });
      });

      flatSlDetails.forEach(({ slGroup, det }, rowIdx) => {
        const r = (isFirstSlSectionRow ? slRestartTpl : slContinueTpl).cloneNode(true);
        const cells = getRowCells(r);

        if (isFirstSlSectionRow) {
          setCellVerticalMerge(doc, cells[0], 'restart');
          setCellVerticalMerge(doc, cells[1], 'restart');
          setCellParagraphLines(doc, cells[1], ['Sanction Letter details']);
        } else {
          setCellVerticalMerge(doc, cells[0], 'continue');
          stripCellNumbering(cells[0]);
          setCellVerticalMerge(doc, cells[1], 'continue');
          setCellParagraphLines(doc, cells[1], ['']);
        }

        const dStr = det.sanctionDate ? dayjs(det.sanctionDate).format('DD MMMM YYYY') : '________';
        const mappedRef = getSanctionRefByFacilityName(slGroup.associatedFacility);
        const refStr = (det.sanctionRefNo || slGroup.sanctionRefNo || mappedRef || '________').trim();
        const extra = det.additionalDetails ? ` ${det.additionalDetails.trim()}` : '';
        const slSegments = (det.customDescription || '').trim()
          ? [{ text: det.customDescription.trim(), bold: true }]
          : [
              { text: 'The Sanction Letter issued to the Borrower on the ', bold: false },
              { text: dStr, bold: Boolean(det.sanctionDate) },
              { text: ' Sanction Ref No. ', bold: false },
              { text: refStr, bold: refStr !== '________' },
              { text: ' by the bank.', bold: false },
              ...(extra ? [{ text: extra, bold: true }] : []),
            ];
        setCellParagraphLines(doc, cells[2], [slSegments]);

        ensureRowCantSplit(doc, r);
        if (rowIdx < flatSlDetails.length - 1 && flatSlDetails.length <= 8) {
          setRowKeepNext(doc, r);
        }

        tbl.insertBefore(r, facHeaderAnchor);
        isFirstSlSectionRow = false;
      });

      // Dynamic Financial Facilities rows (template rows 8 & 9 -> anchor at row 10 Total)
      const facTplRow = rows[8].cloneNode(true);
      const totalRowAnchor = rows[10];
      tbl.removeChild(rows[8]);
      tbl.removeChild(rows[9]);
      let totalAmount = 0;
      const facList = facilities.length ? facilities : [{}];
      facList.forEach((fac) => {
        const r = facTplRow.cloneNode(true);
        const cells = getRowCells(r);
        stripCellNumbering(cells[0]);
        const matched = getFacilityByName(fac.facilityName);
        const facName = (matched?.facilityName || fac.facilityName || '').trim() || 'Facility';
        const rawAmt = Number(String(fac.facilityAmount || 0).replace(/[^0-9.-]/g, '')) || 0;
        totalAmount += rawAmt;
        setCellParagraphLines(doc, cells[1], [[{ text: facName, bold: true }]]);
        setCellParagraphLines(doc, cells[2], [[{ text: `${formatIndianAmount(rawAmt)}/- (${numberToIndianRupeesWords(rawAmt)})`, bold: true }]]);
        ensureRowCantSplit(doc, r);
        tbl.insertBefore(r, totalRowAnchor);
      });

      // Total row (Row 10)
      setCellParagraphLines(doc, getRowCells(totalRowAnchor)[2], [
        [{ text: `${formatIndianAmount(totalAmount)}/-`, bold: true }],
        [{ text: `(${numberToIndianRupeesWords(totalAmount)})`, bold: true }],
      ]);

      // Row 11: Authorizations & Clearances
      if (rows[11]) {
        const authClearances = s3.authorizationsApplicable === 'Yes'
          ? [
              s3.authorizationDescription && s3.authorizationDescription !== 'NA'
                ? [{ text: s3.authorizationDescription.trim(), bold: true }]
                : null,
              s3.section281Details
                ? [{ text: 'Sec 281: ', bold: false }, { text: s3.section281Details.trim(), bold: true }]
                : null,
              s3.nocDetails
                ? [{ text: 'NOC: ', bold: false }, { text: s3.nocDetails.trim(), bold: true }]
                : null,
              s3.otherApprovals?.trim()
                ? [{ text: s3.otherApprovals.trim(), bold: true }]
                : null,
            ].filter(Boolean)
          : ['NA'];
        setCellParagraphLines(doc, getRowCells(rows[11])[2], authClearances.length ? authClearances : ['NA']);
      }

      // Row 12: Ranking of Security Interest
      if (rows[12]) {
        const rankLabel = s3.rankingOfSecurityInterest || 'First';
        const rankSegs = s3.rankingDescription?.trim()
          ? [
              { text: rankLabel, bold: true },
              { text: ' - ', bold: false },
              { text: s3.rankingDescription.trim(), bold: true },
            ]
          : [{ text: rankLabel, bold: true }];
        setCellParagraphLines(doc, getRowCells(rows[12])[2], [rankSegs]);
      }
    }
  }

  // 3. Dynamic Schedule IV (List of Title Documents between "List of the Title Documents" and "SCHEDULE V")
  const bodyChildren = Array.from(body.childNodes).filter((c) => c.nodeType === 1);
  const sch4HeadIdx = bodyChildren.findIndex((el) => el.localName === 'p' && getParagraphText(el).includes('List of the Title Documents'));
  const sch5Idx = bodyChildren.findIndex((el) => el.localName === 'p' && getParagraphText(el).includes('SCHEDULE V'));

  if (sch4HeadIdx !== -1 && sch5Idx !== -1 && sch5Idx > sch4HeadIdx + 1) {
    const firstDocP = bodyChildren.slice(sch4HeadIdx + 1, sch5Idx).find((el) => el.localName === 'p' && getParagraphText(el).trim());
    const tplDocP = firstDocP ? firstDocP.cloneNode(true) : doc.createElementNS(W_NS, 'w:p');
    const anchor5 = bodyChildren[sch5Idx];

    for (let i = sch4HeadIdx + 1; i < sch5Idx; i += 1) {
      body.removeChild(bodyChildren[i]);
    }

    const docsToRender = titleDocs.length > 0 ? titleDocs : [{ documentType: 'Registered Sale Deed' }];
    const hasAutoNumbering = Boolean(tplDocP.getElementsByTagNameNS(W_NS, 'numPr')[0]);
    docsToRender.forEach((td, idx) => {
      const p = tplDocP.cloneNode(true);
      const segments = hasAutoNumbering
        ? buildTitleDocumentSegments(td)
        : [{ text: `(${idx + 1}) `, bold: false }, ...buildTitleDocumentSegments(td)];
      setParagraphStyledRuns(doc, p, segments);
      body.insertBefore(p, anchor5);
    });
  }

  // 4. Dynamic Schedule V (Multiple Immovable Properties between "SCHEDULE V" and "SCHEDULE VI")
  const bodyChildren2 = Array.from(body.childNodes).filter((c) => c.nodeType === 1);
  const sch5StartIdx = bodyChildren2.findIndex((el) => el.localName === 'p' && getParagraphText(el).includes('SCHEDULE V'));
  const sch6Idx = bodyChildren2.findIndex((el) => el.localName === 'p' && getParagraphText(el).includes('SCHEDULE VI'));

  if (sch5StartIdx !== -1 && sch6Idx !== -1) {
    const slice5 = bodyChildren2.slice(sch5StartIdx + 1, sch6Idx);
    const tplTitleP = slice5.find((el) => getParagraphText(el).includes('Description of the Immoveable'))?.cloneNode(true);
    const tplDescP = slice5.find((el) => getParagraphText(el).includes('All that residential'))?.cloneNode(true);
    const tplBoundHeadP = slice5.find((el) => getParagraphText(el).includes('Boundaries'))?.cloneNode(true);
    const tplEastNorthP = slice5.find((el) => getParagraphText(el).includes('East'))?.cloneNode(true);
    const tplWestSouthP = slice5.find((el) => getParagraphText(el).includes('West'))?.cloneNode(true);
    const tplRightsP = slice5.find((el) => getParagraphText(el).includes('together with the right to use common areas'))?.cloneNode(true);
    const anchor6 = bodyChildren2[sch6Idx];

    for (let i = sch5StartIdx + 1; i < sch6Idx; i += 1) {
      body.removeChild(bodyChildren2[i]);
    }

    const propsToRender = properties.length > 0 ? properties : [{}];
    propsToRender.forEach((prop, idx) => {
      if (tplTitleP) {
        const pTitle = tplTitleP.cloneNode(true);
        setParagraphSingleText(doc, pTitle, `Description of the Immoveable Properties-${toRoman(idx + 1)}`);
        body.insertBefore(pTitle, anchor6);
      }
      if (tplDescP) {
        const pDesc = tplDescP.cloneNode(true);
        const propSegments = buildMoePropertySegments(prop);
        setParagraphStyledRuns(doc, pDesc, propSegments);
        body.insertBefore(pDesc, anchor6);
      }
      if (tplBoundHeadP) {
        body.insertBefore(tplBoundHeadP.cloneNode(true), anchor6);
      }
      const b = prop.boundaries || {};
      if (tplEastNorthP) {
        const pEN = tplEastNorthP.cloneNode(true);
        const eastVal = (b.east || '').trim();
        const northVal = (b.north || '').trim();
        setParagraphStyledRuns(doc, pEN, [
          { text: 'East  : ', bold: true },
          { text: eastVal || '—', bold: false },
          { text: '              ', bold: false },
          { text: 'North  : ', bold: true },
          { text: northVal || '—', bold: false },
        ]);
        body.insertBefore(pEN, anchor6);
      }
      if (tplWestSouthP) {
        const pWS = tplWestSouthP.cloneNode(true);
        const westVal = (b.west || '').trim();
        const southVal = (b.south || '').trim();
        setParagraphStyledRuns(doc, pWS, [
          { text: 'West  : ', bold: true },
          { text: westVal || '—', bold: false },
          { text: '              ', bold: false },
          { text: 'South  : ', bold: true },
          { text: southVal || '—', bold: false },
        ]);
        body.insertBefore(pWS, anchor6);
      }
      if (tplRightsP) {
        const pRights = tplRightsP.cloneNode(true);
        const rightsSegments = [];
        const addRight = (txt, isBold = false) => {
          if (rightsSegments.length === 0) {
            rightsSegments.push({ text: 'together with ', bold: false });
          } else {
            rightsSegments.push({ text: ', ', bold: false });
          }
          rightsSegments.push({ text: txt, bold: isBold });
        };
        if (prop.commonAreaRights !== false) addRight('the right to use common areas of the building');
        if (prop.waterFacilities !== false) addRight('the right to use water closet');
        if (prop.drainage !== false) addRight('drainage, lavatories and other conveniences and facilities, amenities');
        if (prop.easementRights !== false) addRight('easementary rights');
        if (prop.fixturesAndFittings !== false) addRight('all fixtures and fittings, both present and future');
        if (prop.otherPropertyRights?.trim()) addRight(prop.otherPropertyRights.trim(), true);
        if (rightsSegments.length > 0) {
          rightsSegments.push({ text: '.', bold: false });
          setParagraphStyledRuns(doc, pRights, rightsSegments);
          body.insertBefore(pRights, anchor6);
        }
      }
    });
  }

  // 5. Schedule VI (NIL or Existing Charges)
  const allP2 = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
  for (const p of allP2) {
    const txt = getParagraphText(p);
    if (txt.trim() === 'NIL') {
      if (s6.hasExistingCharges === 'EXISTING' && existingCharges.length > 0) {
        const chargeSummary = existingCharges
          .map((ch, idx) =>
            `(${idx + 1}) ${ch.chargeHolderName || 'Charge Holder'} — ${ch.natureOfCharge || 'Charge'}${ch.registrationNo ? ` (Reg No. ${ch.registrationNo}${ch.registrationDate ? ` dated ${formatDateDDMMYYYY(ch.registrationDate)}` : ''})` : ''}${ch.outstandingDetails ? ` | ${ch.outstandingDetails}` : ''}`
          )
          .join('\n');
        setParagraphStyledRuns(doc, p, [{ text: chargeSummary, bold: true }]);
      }
    }
  }

  // 6. Signature, Execution Date & Photo/Signature/Thumb Section
  const execDate = execution.executionDate || s1.depositDate;
  const execDay = execDate && dayjs(execDate).isValid() ? dayjs(execDate).format('DD') : '____';
  const execMonth = execDate && dayjs(execDate).isValid() ? dayjs(execDate).format('MMMM') : '________';
  const execYear = execDate && dayjs(execDate).isValid() ? dayjs(execDate).format('YYYY') : String(new Date().getFullYear());

  const WITNESS_TAB_POS = 6300;
  const setTwoColumnLine = (pNode, leftText, rightText, { leftBold = true, rightBold = true, sizeHalfPt = 18 } = {}) => {
    const pPr = getOrCreateFirstChild(doc, pNode, 'w:pPr', 'pPr');
    Array.from(pPr.childNodes).forEach((ch) => {
      if (ch.nodeType === 1 && (ch.localName === 'tabs' || ch.localName === 'ind')) {
        pPr.removeChild(ch);
      }
    });
    const tabsEl = doc.createElementNS(W_NS, 'w:tabs');
    const tabEl = doc.createElementNS(W_NS, 'w:tab');
    tabEl.setAttribute('w:val', 'left');
    tabEl.setAttribute('w:pos', String(WITNESS_TAB_POS));
    tabsEl.appendChild(tabEl);
    pPr.appendChild(tabsEl);

    Array.from(pNode.getElementsByTagNameNS(W_NS, 'r')).forEach((r) => {
      if (r.parentNode === pNode) pNode.removeChild(r);
    });
    Array.from(pNode.getElementsByTagNameNS(W_NS, 'proofErr')).forEach((pe) => {
      if (pe.parentNode === pNode) pNode.removeChild(pe);
    });

    const appendTextRun = (txt, bold) => {
      if (!txt) return;
      const r = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      const bEl = doc.createElementNS(W_NS, 'w:b');
      bEl.setAttribute('w:val', bold ? '1' : '0');
      const bCsEl = doc.createElementNS(W_NS, 'w:bCs');
      bCsEl.setAttribute('w:val', bold ? '1' : '0');
      const sz = doc.createElementNS(W_NS, 'w:sz');
      sz.setAttribute('w:val', String(sizeHalfPt));
      const szCs = doc.createElementNS(W_NS, 'w:szCs');
      szCs.setAttribute('w:val', String(sizeHalfPt));
      rPr.appendChild(bEl);
      rPr.appendChild(bCsEl);
      rPr.appendChild(sz);
      rPr.appendChild(szCs);
      r.appendChild(rPr);
      const t = doc.createElementNS(W_NS, 'w:t');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = txt;
      r.appendChild(t);
      pNode.appendChild(r);
    };

    appendTextRun(leftText, leftBold);
    if (rightText) {
      const tabRun = doc.createElementNS(W_NS, 'w:r');
      tabRun.appendChild(doc.createElementNS(W_NS, 'w:tab'));
      pNode.appendChild(tabRun);
      appendTextRun(rightText, rightBold);
    }
  };

  // 6A. Dynamic Security Provider Signatures + Fixed 2 Witnesses ("IN WITNESS THERE OF")
  const bodyChildren3 = Array.from(body.childNodes).filter((c) => c.nodeType === 1);
  const sigHeadingIdx = bodyChildren3.findIndex(
    (el) => el.localName === 'p' && getParagraphText(el).includes('Signature and name of the Security Provider depositing the title deeds')
  );
  const sp2LineIdx = bodyChildren3.findIndex(
    (el, idx) => idx > sigHeadingIdx && el.localName === 'p' && getParagraphText(el).includes('(2) HEMADEVI PREMSHANKAR MAURYA')
  );
  const bankSigAnchorIdx = bodyChildren3.findIndex(
    (el, idx) => idx > sp2LineIdx && el.localName === 'p' && getParagraphText(el).includes('_________________________')
  );

  if (sigHeadingIdx !== -1 && sp2LineIdx !== -1 && bankSigAnchorIdx !== -1) {
    const sigHeadingP = bodyChildren3[sigHeadingIdx];
    setTwoColumnLine(
      sigHeadingP,
      'Signature and name of the Security Provider depositing the title deeds',
      'IN WITNESS THERE OF',
      { leftBold: false, rightBold: true, sizeHalfPt: 20 }
    );

    const sp1SigLineTpl = bodyChildren3.find(
      (el, idx) => idx > sigHeadingIdx && idx < sp2LineIdx && el.localName === 'p' && getParagraphText(el).includes('____')
    )?.cloneNode(true);
    const sp1NameTpl = bodyChildren3.find(
      (el, idx) => idx > sigHeadingIdx && idx < sp2LineIdx && el.localName === 'p' && getParagraphText(el).includes('(1) PREMSHANKAR LALMANI MAURYA')
    )?.cloneNode(true);
    const spacerTpl = doc.createElementNS(W_NS, 'w:p');
    const bankSigAnchor = bodyChildren3[bankSigAnchorIdx];

    for (let i = sigHeadingIdx + 1; i < bankSigAnchorIdx; i += 1) {
      body.removeChild(bodyChildren3[i]);
    }

    const sigProviders = securityProviders.length > 0 ? securityProviders : [{}];
    const sigRowCount = Math.max(sigProviders.length, 2);

    body.insertBefore(spacerTpl.cloneNode(true), bankSigAnchor);
    for (let idx = 0; idx < sigRowCount; idx += 1) {
      const hasSp = idx < sigProviders.length;
      const spName = hasSp
        ? `(${idx + 1}) ${(sigProviders[idx]?.fullName || `[Security Provider ${idx + 1}]`).trim()}`
        : '';
      const witnessLabel =
        idx === 0 ? '1.___________________________' : idx === 1 ? '2.___________________________' : '';

      if (idx > 0) {
        body.insertBefore(spacerTpl.cloneNode(true), bankSigAnchor);
      }

      const pSigLine = sp1SigLineTpl ? sp1SigLineTpl.cloneNode(true) : doc.createElementNS(W_NS, 'w:p');
      pSigLine.removeAttribute('w14:paraId');
      setTwoColumnLine(pSigLine, hasSp ? '______________________________' : '', '', {
        leftBold: false,
        sizeHalfPt: 22,
      });
      body.insertBefore(pSigLine, bankSigAnchor);

      const pName = sp1NameTpl ? sp1NameTpl.cloneNode(true) : doc.createElementNS(W_NS, 'w:p');
      pName.removeAttribute('w14:paraId');
      setTwoColumnLine(pName, spName, witnessLabel, {
        leftBold: true,
        rightBold: true,
        sizeHalfPt: 18,
      });
      body.insertBefore(pName, bankSigAnchor);
    }
    body.insertBefore(spacerTpl.cloneNode(true), bankSigAnchor);
  }

  // 6B. Dynamic Borrower Photo, Signature & Thumb Impression Blocks (1..N)
  const imgCounter = { count: 0 };
  let drawingIdSeq = 2000000;
  const assignUniqueDrawingIds = (rootNode) => {
    const docPrs = Array.from(rootNode.getElementsByTagNameNS(WP_NS, 'docPr'));
    docPrs.forEach((node) => {
      drawingIdSeq += 1;
      node.setAttribute('id', String(drawingIdSeq));
    });
  };

  const bodyChildren4 = Array.from(body.childNodes).filter((c) => c.nodeType === 1);
  const borrowerPhotoHeadingIdx = bodyChildren4.findIndex(
    (el) => el.localName === 'p' && getParagraphText(el).includes('Photo, Signature & Thumb Impression of Borrower')
  );
  const firstBorrowerBlockIdx = bodyChildren4.findIndex(
    (el, idx) => idx > borrowerPhotoHeadingIdx && el.localName === 'p' && getParagraphText(el).includes('(1) PREMSHANKAR LALMANI MAURYA')
  );
  const secondBorrowerBlockIdx = bodyChildren4.findIndex(
    (el, idx) => idx > firstBorrowerBlockIdx && el.localName === 'p' && getParagraphText(el).includes('(2) HEMADEVI PREMSHANKAR MAURYA')
  );
  const bankPhotoHeadingIdx = bodyChildren4.findIndex(
    (el, idx) => idx > secondBorrowerBlockIdx && el.localName === 'p' && getParagraphText(el).includes('Photo, Signature & Thumb Impression of Bank Officer')
  );

  if (
    borrowerPhotoHeadingIdx !== -1 &&
    firstBorrowerBlockIdx !== -1 &&
    secondBorrowerBlockIdx !== -1 &&
    bankPhotoHeadingIdx !== -1
  ) {
    const borrowerBlockTpl = bodyChildren4
      .slice(firstBorrowerBlockIdx, secondBorrowerBlockIdx)
      .map((node) => node.cloneNode(true));
    const bankPhotoAnchor = bodyChildren4[bankPhotoHeadingIdx];

    // Remove static (1) and (2) blocks while keeping the trailing spacer before Bank Officer if present.
    const removeEndIdx = bankPhotoHeadingIdx - 1;
    for (let i = firstBorrowerBlockIdx; i < removeEndIdx; i += 1) {
      body.removeChild(bodyChildren4[i]);
    }

    const photoCount = Math.max(borrowers.length, securityProviders.length, 1);
    const photoEntries = Array.from({ length: photoCount }, (_, idx) => {
      const br = borrowers[idx];
      const sp = securityProviders[idx];
      return {
        fullName: (br?.fullName || sp?.fullName || `[Borrower ${idx + 1}]`).trim(),
        photoImage: br?.photoImage || sp?.photoImage || '',
        thumbImage: br?.thumbImage || sp?.thumbImage || '',
        signatureImage: br?.signatureImage || sp?.signatureImage || '',
      };
    });

    const insertTarget =
      removeEndIdx >= firstBorrowerBlockIdx && bodyChildren4[removeEndIdx]?.parentNode === body
        ? bodyChildren4[removeEndIdx]
        : bankPhotoAnchor;

    for (let idx = 0; idx < photoEntries.length; idx += 1) {
      const entry = photoEntries[idx];
      if (idx > 0) {
        const gapP = doc.createElementNS(W_NS, 'w:p');
        body.insertBefore(gapP, insertTarget);
      }

      let photoDone = false;
      let thumbDone = false;
      for (let bIdx = 0; bIdx < borrowerBlockTpl.length; bIdx += 1) {
        const clonedP = borrowerBlockTpl[bIdx].cloneNode(true);
        clonedP.removeAttribute('w14:paraId');
        const pTxt = getParagraphText(clonedP);

        if (bIdx === 0 || pTxt.includes('(1) PREMSHANKAR LALMANI MAURYA')) {
          setParagraphStyledRuns(doc, clonedP, [{ text: `(${idx + 1}) ${entry.fullName}`, bold: true }]);
        } else if (
          clonedP.getElementsByTagNameNS(WP_NS, 'inline').length > 0 ||
          clonedP.getElementsByTagNameNS(WP_NS, 'anchor').length > 0
        ) {
          if (!photoDone) {
            photoDone = true;
            if (entry.photoImage) {
              await addEmbeddedImageParagraph(
                zip,
                relsDoc,
                contentTypesDoc,
                doc,
                clonedP,
                entry.photoImage,
                110,
                125,
                imgCounter
              );
            } else {
              assignUniqueDrawingIds(clonedP);
            }
          } else if (!thumbDone) {
            thumbDone = true;
            if (entry.thumbImage) {
              await addEmbeddedImageParagraph(
                zip,
                relsDoc,
                contentTypesDoc,
                doc,
                clonedP,
                entry.thumbImage,
                110,
                95,
                imgCounter
              );
            } else {
              assignUniqueDrawingIds(clonedP);
            }
          } else {
            assignUniqueDrawingIds(clonedP);
          }
        } else if (pTxt.includes('….………………………………………') && entry.signatureImage) {
          await addEmbeddedImageParagraph(
            zip,
            relsDoc,
            contentTypesDoc,
            doc,
            clonedP,
            entry.signatureImage,
            140,
            55,
            imgCounter
          );
        }

        body.insertBefore(clonedP, insertTarget);
      }
    }
  }

  // 6C. Bank Officer Photo/Signature, Execution Date & Bank Short Name
  const allP3 = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
  let inBankPhotoSection = false;

  for (let i = 0; i < allP3.length; i += 1) {
    const p = allP3[i];
    const txt = getParagraphText(p);
    if (!txt) {
      const hasDrawing =
        p.getElementsByTagNameNS(WP_NS, 'inline').length > 0 ||
        p.getElementsByTagNameNS(WP_NS, 'anchor').length > 0;
      if (hasDrawing && inBankPhotoSection) {
        if (execution._bankPhotoReplaced !== true && execution.bankOfficerPhotoImage) {
          execution._bankPhotoReplaced = true;
          await addEmbeddedImageParagraph(
            zip,
            relsDoc,
            contentTypesDoc,
            doc,
            p,
            execution.bankOfficerPhotoImage,
            110,
            125,
            imgCounter
          );
        } else if (execution._bankSigReplaced !== true && execution.bankOfficerSignatureImage) {
          execution._bankSigReplaced = true;
          await addEmbeddedImageParagraph(
            zip,
            relsDoc,
            contentTypesDoc,
            doc,
            p,
            execution.bankOfficerSignatureImage,
            140,
            60,
            imgCounter
          );
        }
      }
      continue;
    }

    if (txt.includes('Photo, Signature & Thumb Impression of Bank Officer')) {
      inBankPhotoSection = true;
    }

    replaceInParagraph(p, 'Mr. Pritesh Mahla - Manager', officerFull, { bold: true });
    replaceInParagraph(p, 'For, Axis Bank Ltd', `For, ${bankShortName}`, { bold: true });

    if (txt.includes('Dated this') && txt.includes('day of')) {
      const hasExecDate = Boolean(execDate && dayjs(execDate).isValid());
      setParagraphStyledRuns(doc, p, [
        { text: 'Dated this ', bold: false },
        { text: execDay, bold: hasExecDate },
        { text: ' day of ', bold: false },
        { text: execMonth, bold: hasExecDate },
        { text: ' ', bold: false },
        { text: execYear, bold: true },
      ]);
    }
  }

  const serializer = new XMLSerializer();
  enforceTimesNewRomanInXmlDoc(doc, { ensureOnRuns: true });
  await normalizePackageFontsToTimesNewRoman(zip, parser, serializer);

  zip.file('word/document.xml', serializer.serializeToString(doc));
  zip.file('word/_rels/document.xml.rels', serializer.serializeToString(relsDoc));
  zip.file('[Content_Types].xml', serializer.serializeToString(contentTypesDoc));

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
