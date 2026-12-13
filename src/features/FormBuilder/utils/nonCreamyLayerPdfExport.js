import { rgb } from 'pdf-lib';
import { buildPdf, downloadPdf, printPdf } from './panPdfExport';
import { loadPropertyTaxGhanshyamFont } from './propertyTaxPdfExport';
import { buildNonCreamyLayerOverlays } from './nonCreamyLayerOverlay';
import {
  NON_CREAMY_LAYER_FORM_PAGES,
  NON_CREAMY_LAYER_PAGE,
  NON_CREAMY_LAYER_TEMPLATE_URL,
} from '../constants/nonCreamyLayerLayout';

function sanitizeUnicodeFileName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function downloadNonCreamyLayerPdf(data, options = {}) {
  const ghanshyam = await loadPropertyTaxGhanshyamFont();
  const applicantName = sanitizeUnicodeFileName(data?.applicant?.fullName);
  const fileName = applicantName
    ? `${applicantName} - Non-Creamy-Layer-Certificate.pdf`
    : 'Non-Creamy-Layer-Certificate.pdf';
  return downloadPdf(data, {
    ...options,
    templateUrl: NON_CREAMY_LAYER_TEMPLATE_URL,
    maxPages: options.maxPages ?? NON_CREAMY_LAYER_FORM_PAGES,
    buildOverlays: buildNonCreamyLayerOverlays,
    formPages: NON_CREAMY_LAYER_FORM_PAGES,
    pageSize: NON_CREAMY_LAYER_PAGE,
    fontBytes: null,
    extraFonts: { ghanshyam },
    inkColor: rgb(0, 0, 0),
    filePrefix: 'Non-Creamy-Layer-Certificate',
    fileName,
  });
}

export async function printNonCreamyLayerPdf(data, options = {}) {
  const ghanshyam = await loadPropertyTaxGhanshyamFont();
  return printPdf(data, {
    ...options,
    templateUrl: NON_CREAMY_LAYER_TEMPLATE_URL,
    maxPages: options.maxPages ?? NON_CREAMY_LAYER_FORM_PAGES,
    buildOverlays: buildNonCreamyLayerOverlays,
    formPages: NON_CREAMY_LAYER_FORM_PAGES,
    pageSize: NON_CREAMY_LAYER_PAGE,
    fontBytes: null,
    extraFonts: { ghanshyam },
    inkColor: rgb(0, 0, 0),
    filePrefix: 'Non-Creamy-Layer-Certificate',
  });
}

export async function buildNonCreamyLayerPdf(data, options = {}) {
  const ghanshyam = await loadPropertyTaxGhanshyamFont();
  return buildPdf(data, {
    templateUrl: NON_CREAMY_LAYER_TEMPLATE_URL,
    maxPages: options.maxPages ?? NON_CREAMY_LAYER_FORM_PAGES,
    buildOverlays: buildNonCreamyLayerOverlays,
    formPages: NON_CREAMY_LAYER_FORM_PAGES,
    pageSize: NON_CREAMY_LAYER_PAGE,
    fontBytes: null,
    extraFonts: { ghanshyam },
    inkColor: rgb(0, 0, 0),
  });
}
