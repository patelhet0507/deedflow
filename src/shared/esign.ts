// Pure helpers for validating and checking employee e-signature data URLs.
// Shared between the Express server, React UI, and node:test unit tests.

export const MAX_ESIGN_DATA_URL_LENGTH = 350_000;
export const ALLOWED_ESIGN_MIMES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'] as const;

export const FORWARD_ESIGN_ACTIONS = new Set([
  'SUBMIT',
  'REQUEST_EXECUTION',
  'APPROVE',
  'COMPLETE',
  'SKIP_BY_EXCEPTION',
]);

export type EsignValidationResult =
  | { valid: true; dataUrl: string; mimeType: string }
  | { valid: false; error: string };

const ESIGN_DATA_URL_RE = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

export function validateEsignDataUrl(raw: unknown): EsignValidationResult {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Please upload or draw your e-signature.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please upload or draw your e-signature.' };
  }
  if (trimmed.length > MAX_ESIGN_DATA_URL_LENGTH) {
    return {
      valid: false,
      error: 'E-signature image is too large. Please upload a smaller PNG, JPG, or WebP image (under 250 KB).',
    };
  }
  const match = ESIGN_DATA_URL_RE.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      error: 'Only PNG, JPG, or WebP image signatures are supported.',
    };
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Body = match[2].replace(/\s+/g, '');
  if (base64Body.length < 32) {
    return {
      valid: false,
      error: 'The e-signature image appears empty. Please draw or upload a clear signature.',
    };
  }
  return {
    valid: true,
    dataUrl: `data:${mimeType};base64,${base64Body}`,
    mimeType,
  };
}

export function actionRequiresEsign(actionCode: string): boolean {
  return FORWARD_ESIGN_ACTIONS.has(actionCode);
}
