import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  actionRequiresEsign,
  MAX_ESIGN_DATA_URL_LENGTH,
  validateEsignDataUrl,
} from './esign.ts';

const VALID_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('e-signature validation', () => {
  it('accepts valid png/jpeg/webp data URLs and normalizes image/jpg', () => {
    const png = validateEsignDataUrl(`data:image/png;base64,${VALID_PNG_BASE64}`);
    assert.equal(png.valid, true);
    if (png.valid) assert.equal(png.mimeType, 'image/png');

    const jpg = validateEsignDataUrl(`data:image/jpg;base64,${VALID_PNG_BASE64}`);
    assert.equal(jpg.valid, true);
    if (jpg.valid) {
      assert.equal(jpg.mimeType, 'image/jpeg');
      assert.ok(jpg.dataUrl.startsWith('data:image/jpeg;base64,'));
    }

    const webp = validateEsignDataUrl(`data:image/webp;base64,${VALID_PNG_BASE64}`);
    assert.equal(webp.valid, true);
    if (webp.valid) assert.equal(webp.mimeType, 'image/webp');
  });

  it('rejects empty, non-string, SVG/HTML, and oversized signatures', () => {
    assert.equal(validateEsignDataUrl('').valid, false);
    assert.equal(validateEsignDataUrl(null).valid, false);
    assert.equal(validateEsignDataUrl('data:image/svg+xml;base64,' + VALID_PNG_BASE64).valid, false);
    assert.equal(validateEsignDataUrl('https://evil.example/sig.png').valid, false);
    assert.equal(validateEsignDataUrl('data:image/png;base64,AAAA').valid, false);
    assert.equal(
      validateEsignDataUrl(`data:image/png;base64,${'A'.repeat(MAX_ESIGN_DATA_URL_LENGTH)}`).valid,
      false
    );
  });

  it('requires e-signature for forward stage completion actions only', () => {
    assert.equal(actionRequiresEsign('SUBMIT'), true);
    assert.equal(actionRequiresEsign('REQUEST_EXECUTION'), true);
    assert.equal(actionRequiresEsign('APPROVE'), true);
    assert.equal(actionRequiresEsign('COMPLETE'), true);
    assert.equal(actionRequiresEsign('SKIP_BY_EXCEPTION'), true);
    assert.equal(actionRequiresEsign('SEND_BACK'), false);
    assert.equal(actionRequiresEsign('REOPEN'), false);
  });
});
