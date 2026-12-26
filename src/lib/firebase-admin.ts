import { initializeApp, getApps, getApp, cert, type AppOptions } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export function hasAdminCredentials(): boolean {
  if (process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim()) return true;
  if (process.env['FIREBASE_CLIENT_EMAIL']?.trim() && process.env['FIREBASE_PRIVATE_KEY']?.trim()) return true;
  return false;
}

function buildAdminOptions(): AppOptions {
  const serviceAccountJson = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();
  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return {
        credential: cert(parsed),
        projectId: parsed.project_id || process.env['FIREBASE_PROJECT_ID'] || firebaseConfig.projectId,
      };
    } catch (err) {
      console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', err);
    }
  }

  const clientEmail = process.env['FIREBASE_CLIENT_EMAIL']?.trim();
  const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');
  const projectId = process.env['FIREBASE_PROJECT_ID']?.trim() || firebaseConfig.projectId;

  if (clientEmail && privateKey) {
    return {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    };
  }

  return { projectId };
}

let cachedAuth: ReturnType<typeof getAuth> | null = null;

export function getAdminAuth() {
  if (!cachedAuth) {
    const adminApp = getApps().length ? getApp() : initializeApp(buildAdminOptions());
    cachedAuth = getAuth(adminApp);
  }
  return cachedAuth;
}

export const adminAuth = {
  verifyIdToken: (...args: Parameters<ReturnType<typeof getAuth>['verifyIdToken']>) =>
    getAdminAuth().verifyIdToken(...args),
  createUser: (...args: Parameters<ReturnType<typeof getAuth>['createUser']>) =>
    getAdminAuth().createUser(...args),
  updateUser: (...args: Parameters<ReturnType<typeof getAuth>['updateUser']>) =>
    getAdminAuth().updateUser(...args),
  getUserByEmail: (...args: Parameters<ReturnType<typeof getAuth>['getUserByEmail']>) =>
    getAdminAuth().getUserByEmail(...args),
};
