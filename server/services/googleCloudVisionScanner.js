import fs from 'fs';
import crypto from 'crypto';
import axios from 'axios';
import {
  generateHtmlFromBlocks,
  generateMarkdownFromBlocks,
} from './googleDocumentScanner.js';

const VISION_FILES_ENDPOINT = 'https://vision.googleapis.com/v1/files:annotate';
const DEFAULT_TIMEOUT_MS = 45000;
const MAX_PAGES_PER_BATCH = 5; // Google Cloud Vision synchronous files:annotate limit

export class CloudVisionError extends Error {
  constructor(message, { category = 'PROVIDER_ERROR', status = null, cause = null } = {}) {
    super(message);
    this.name = 'CloudVisionError';
    this.category = category;
    this.status = status;
    if (cause) this.cause = cause;
  }
}

function classifyCloudVisionError(err) {
  if (err instanceof CloudVisionError) return err;

  const status = err?.response?.status ?? null;
  const errObj = err?.response?.data?.error;
  const reason = errObj?.details?.find((d) => d?.reason)?.reason;
  const baseMessage =
    errObj?.message ||
    err?.message ||
    'Unknown Google Cloud Vision error';
  const apiMessage = reason ? `${baseMessage} [${reason}]` : baseMessage;
  const lower = String(apiMessage).toLowerCase();

  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT' || lower.includes('timeout')) {
    return new CloudVisionError(`Google Cloud Vision timed out: ${apiMessage}`, {
      category: 'TIMEOUT',
      status,
      cause: err,
    });
  }

  if (
    err?.code === 'ECONNREFUSED' ||
    err?.code === 'ENOTFOUND' ||
    err?.code === 'EAI_AGAIN' ||
    err?.code === 'ECONNRESET'
  ) {
    return new CloudVisionError(`Google Cloud Vision network failure (${err.code}): ${apiMessage}`, {
      category: 'NETWORK_ERROR',
      status,
      cause: err,
    });
  }

  if (status === 401 || status === 403 || lower.includes('api key') || lower.includes('billing')) {
    return new CloudVisionError(`Google Cloud Vision auth/billing error (${status || 403}): ${apiMessage}`, {
      category: 'AUTH_ERROR',
      status: status || 403,
      cause: err,
    });
  }

  if (status === 429 || lower.includes('quota') || lower.includes('rate limit')) {
    return new CloudVisionError(`Google Cloud Vision quota exceeded: ${apiMessage}`, {
      category: 'QUOTA_EXCEEDED',
      status: 429,
      cause: err,
    });
  }

  if (status === 400 || status === 404 || status === 422) {
    return new CloudVisionError(`Google Cloud Vision invalid request (${status}): ${apiMessage}`, {
      category: 'INVALID_REQUEST',
      status,
      cause: err,
    });
  }

  if (status && status >= 500) {
    return new CloudVisionError(`Google Cloud Vision server error (${status}): ${apiMessage}`, {
      category: 'PROVIDER_OUTAGE',
      status,
      cause: err,
    });
  }

  return new CloudVisionError(`Google Cloud Vision failed: ${apiMessage}`, {
    category: 'PROVIDER_ERROR',
    status,
    cause: err,
  });
}

function buildLanguageHints(preferredLang) {
  const hints = [];
  if (preferredLang) hints.push(preferredLang);
  for (const fallback of ['gu', 'en', 'hi']) {
    if (!hints.includes(fallback)) hints.push(fallback);
  }
  return hints;
}

function extractPageBlocks(pageResp, pageNumber) {
  const annotation = pageResp?.fullTextAnnotation;
  const fullText = (annotation?.text || '').trim();
  const blocks = [];

  const visionBlocks = annotation?.pages?.[0]?.blocks || [];
  if (visionBlocks.length > 0) {
    visionBlocks.forEach((blk, idx) => {
      const paragraphs = blk.paragraphs || [];
      const text = paragraphs
        .map((p) =>
          (p.words || [])
            .map((w) => (w.symbols || []).map((s) => s.text || '').join(''))
            .join(' ')
            .trim()
        )
        .filter(Boolean)
        .join('\n')
        .trim();

      if (!text) return;
      const isHeading = idx === 0 && text.length < 70 && !text.endsWith('.');
      blocks.push({
        id: `p${pageNumber}_gcv_${idx}`,
        pageNumber,
        type: isHeading ? 'heading' : 'paragraph',
        level: isHeading ? 2 : 2,
        content: text,
        confidence: typeof blk.confidence === 'number' ? Math.round(blk.confidence * 100) / 100 : 0.96,
      });
    });
  }

  if (blocks.length === 0 && fullText) {
    fullText
      .split(/\n\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((para, idx) => {
        blocks.push({
          id: `p${pageNumber}_gcv_${idx}`,
          pageNumber,
          type: 'paragraph',
          level: 2,
          content: para,
          confidence: 0.95,
        });
      });
  }

  const avgConf =
    blocks.length > 0
      ? Math.round((blocks.reduce((s, b) => s + (b.confidence || 0.95), 0) / blocks.length) * 100) / 100
      : 0.95;

  return {
    pageMeta: {
      pageNumber,
      pageType: 'scanned',
      characterCount: fullText.length,
      ocrConfidence: avgConf,
      detectedLanguages: ['gu'],
    },
    blocks,
  };
}

/**
 * Performs native PDF OCR using Google Cloud Vision `files:annotate`
 * (batches up to 5 pages per synchronous request; works natively on Vercel without pdftoppm).
 *
 * @param {string} pdfFilePath
 * @param {string} fileName
 * @param {string} preferredLang
 * @param {object} [options]
 * @returns {Promise<object>} Result adhering to DocumentAI frontend schema
 */
export async function scanPdfWithCloudVision(
  pdfFilePath,
  fileName = 'document.pdf',
  preferredLang = 'gu',
  options = {}
) {
  const apiKey = (options.apiKey ?? process.env.GOOGLE_CLOUD_VISION_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new CloudVisionError('GOOGLE_CLOUD_VISION_API_KEY is not configured.', {
      category: 'CONFIG_MISSING',
    });
  }

  const timeoutMs = Number(
    options.timeoutMs ?? process.env.GOOGLE_CLOUD_VISION_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS
  );
  const httpPost = options.httpPost || axios.post;
  const startTime = Date.now();

  const fileBuffer = fs.readFileSync(pdfFilePath);
  const base64Pdf = fileBuffer.toString('base64');
  const endpoint = `${VISION_FILES_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;
  const languageHints = buildLanguageHints(preferredLang);

  const allPages = [];
  const allBlocks = [];
  let totalPages = null;

  const fetchBatch = async (pageNumbers) => {
    const requestBody = {
      requests: [
        {
          inputConfig: {
            content: base64Pdf,
            mimeType: 'application/pdf',
          },
          features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
          imageContext: { languageHints },
          pages: pageNumbers,
        },
      ],
    };

    let response;
    try {
      response = await httpPost(endpoint, requestBody, {
        headers: { 'Content-Type': 'application/json' },
        timeout: timeoutMs,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });
    } catch (err) {
      throw classifyCloudVisionError(err);
    }

    const fileResult = response?.data?.responses?.[0];
    if (!fileResult) {
      throw new CloudVisionError('Google Cloud Vision returned an empty response.', {
        category: 'INVALID_RESPONSE',
      });
    }

    if (fileResult.error) {
      throw new CloudVisionError(
        `Google Cloud Vision error: ${fileResult.error.message || 'Unknown error'}`,
        {
          category: 'PROVIDER_ERROR',
          status: fileResult.error.code || null,
        }
      );
    }

    if (totalPages === null) {
      totalPages = fileResult.totalPages || (fileResult.responses || []).length || 1;
    }

    const pageResponses = fileResult.responses || [];
    pageResponses.forEach((pResp, idx) => {
      const pNum = pResp?.context?.pageNumber || pageNumbers[idx] || idx + 1;
      if (pResp?.error) {
        console.warn(`[Cloud Vision OCR] Page ${pNum} error: ${pResp.error.message}`);
        return;
      }
      const { pageMeta, blocks } = extractPageBlocks(pResp, pNum);
      pageMeta.detectedLanguages = [preferredLang];
      allPages.push(pageMeta);
      allBlocks.push(...blocks);
    });
  };

  // Batch 1: pages 1..5 (also discovers totalPages)
  await fetchBatch([1, 2, 3, 4, 5]);

  // Remaining batches if PDF has > 5 pages
  for (let start = 6; start <= (totalPages || 1); start += MAX_PAGES_PER_BATCH) {
    const batch = [];
    for (let p = start; p < start + MAX_PAGES_PER_BATCH && p <= totalPages; p += 1) {
      batch.push(p);
    }
    await fetchBatch(batch);
  }

  const durationMs = Date.now() - startTime;
  const resolvedTotalPages = totalPages || allPages.length || 1;
  const markdownContent = generateMarkdownFromBlocks(allBlocks, fileName);
  const htmlContent = generateHtmlFromBlocks(allBlocks, fileName);

  const avgConfidence =
    allBlocks.length > 0
      ? Math.round((allBlocks.reduce((s, b) => s + (b.confidence || 0.95), 0) / allBlocks.length) * 100) / 100
      : 0.95;

  console.log(
    `[Cloud Vision OCR] Successfully processed '${fileName}' (${resolvedTotalPages} page(s)) in ${durationMs}ms`
  );

  return {
    success: true,
    documentId: crypto.randomUUID(),
    fileName,
    totalPages: resolvedTotalPages,
    overallConfidence: avgConfidence,
    processingTimeMs: durationMs,
    engine: 'google-cloud-vision',
    provider: 'cloud-vision',
    summary: {
      digitalPagesCount: 0,
      scannedPagesCount: resolvedTotalPages,
      primaryLanguages: [preferredLang],
      documentTitle: fileName.replace(/\.pdf$/i, ''),
      entities: {},
    },
    output: {
      markdown: markdownContent,
      html: htmlContent,
      json: {
        summary: {
          title: fileName.replace(/\.pdf$/i, ''),
          primaryLanguages: [preferredLang],
        },
        pages: allPages,
        blocks: allBlocks,
      },
    },
  };
}
