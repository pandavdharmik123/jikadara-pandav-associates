import { PDFDocument, rgb } from 'pdf-lib';
import { buildPdf } from './panPdfExport';
import { loadPropertyTaxGhanshyamFont } from './propertyTaxPdfExport';
import { buildIncomeCertificateOverlays } from './incomeCertificateOverlay';
import {
  INCOME_CERTIFICATE_FORM_PAGES,
  INCOME_CERTIFICATE_PAGE,
  INCOME_CERTIFICATE_TEMPLATE_URL,
} from '../constants/incomeCertificateLayout';

function sanitizeFileName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function buildFilteredIncomeCertificatePdf(data, { appendix = 'combined', coordOverrides = null } = {}) {
  const ghanshyam = await loadPropertyTaxGhanshyamFont();
  const fullBytes = await buildPdf(data, {
    templateUrl: INCOME_CERTIFICATE_TEMPLATE_URL,
    maxPages: INCOME_CERTIFICATE_FORM_PAGES,
    buildOverlays: (d) => buildIncomeCertificateOverlays(d, coordOverrides),
    formPages: INCOME_CERTIFICATE_FORM_PAGES,
    pageSize: INCOME_CERTIFICATE_PAGE,
    fontBytes: null,
    extraFonts: { ghanshyam },
    inkColor: rgb(0, 0, 0),
  });

  if (appendix === 'combined') return fullBytes;

  const doc = await PDFDocument.load(fullBytes);
  if (appendix === '1') {
    // Keep pages 1 and 2 (0-indexed 0, 1); remove page 3 (index 2)
    if (doc.getPageCount() >= 3) doc.removePage(2);
  } else if (appendix === '2') {
    // Keep page 3 only (index 2); remove pages 2 and 1
    if (doc.getPageCount() >= 3) {
      doc.removePage(1);
      doc.removePage(0);
    }
  }
  return doc.save();
}

export async function downloadIncomeCertificatePdf(data, options = {}) {
  const appendix = options.appendix || 'combined';
  const bytes = await buildFilteredIncomeCertificatePdf(data, options);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const applicantName = sanitizeFileName(data?.applicant?.fullName);
  const suffix =
    appendix === '1'
      ? 'Income-Certificate-Appendix-1'
      : appendix === '2'
        ? 'Income-Certificate-Appendix-2'
        : 'Income-Certificate-Combined';
  link.href = url;
  link.download = applicantName ? `${applicantName} - ${suffix}.pdf` : `${suffix}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return blob;
}

export async function printIncomeCertificatePdf(data, options = {}) {
  const bytes = await buildFilteredIncomeCertificatePdf(data, options);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    await downloadIncomeCertificatePdf(data, options);
    return 'downloaded';
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'opened';
}
