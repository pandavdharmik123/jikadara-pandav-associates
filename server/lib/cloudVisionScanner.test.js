import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { scanPdfWithCloudVision, CloudVisionError } from '../services/googleCloudVisionScanner.js';

test('scanPdfWithCloudVision processes >5 page PDF in batches of 5 and returns DocumentAI schema', async () => {
  const tmpFile = path.join(os.tmpdir(), `gcv_test_${Date.now()}.pdf`);
  fs.writeFileSync(tmpFile, '%PDF-1.4\n');
  const batches = [];

  try {
    const result = await scanPdfWithCloudVision(tmpFile, 'sample-deed.pdf', 'gu', {
      apiKey: 'AIzaTestKey',
      httpPost: async (url, body) => {
        assert.match(url, /vision\.googleapis\.com\/v1\/files:annotate/);
        const pagesReq = body.requests[0].pages;
        batches.push(pagesReq);
        return {
          data: {
            responses: [
              {
                totalPages: 7,
                responses: pagesReq.map((pNum) => ({
                  context: { pageNumber: pNum },
                  fullTextAnnotation: {
                    text: `ગુજરાતી લખાણ પાનું ${pNum}`,
                    pages: [
                      {
                        blocks: [
                          {
                            confidence: 0.98,
                            paragraphs: [
                              {
                                words: [
                                  { symbols: [{ text: 'ગુજરાતી' }] },
                                  { symbols: [{ text: `પાનું-${pNum}` }] },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                })),
              },
            ],
          },
        };
      },
    });

    assert.deepEqual(batches, [
      [1, 2, 3, 4, 5],
      [6, 7],
    ]);
    assert.equal(result.success, true);
    assert.equal(result.engine, 'google-cloud-vision');
    assert.equal(result.provider, 'cloud-vision');
    assert.equal(result.totalPages, 7);
    assert.equal(result.output.json.pages.length, 7);
    assert.match(result.output.markdown, /ગુજરાતી પાનું-7/);
    assert.match(result.output.html, /doc-page/);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('scanPdfWithCloudVision throws AUTH_ERROR on 403 billing/key error', async () => {
  const tmpFile = path.join(os.tmpdir(), `gcv_err_${Date.now()}.pdf`);
  fs.writeFileSync(tmpFile, '%PDF-1.4\n');

  try {
    await assert.rejects(
      () =>
        scanPdfWithCloudVision(tmpFile, 'err.pdf', 'gu', {
          apiKey: 'AIzaInvalid',
          httpPost: async () => {
            const err = new Error('API key not valid');
            err.response = { status: 403, data: { error: { message: 'API key not valid' } } };
            throw err;
          },
        }),
      (err) => err instanceof CloudVisionError && err.category === 'AUTH_ERROR' && err.status === 403
    );
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('scanPdfWithCloudVision throws CONFIG_MISSING when API key is empty', async () => {
  await assert.rejects(
    () => scanPdfWithCloudVision('/tmp/missing.pdf', 'test.pdf', 'gu', { apiKey: '' }),
    (err) => err instanceof CloudVisionError && err.category === 'CONFIG_MISSING'
  );
});
