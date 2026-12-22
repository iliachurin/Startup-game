import { createAuth } from '../modules/appwrite/auth';
import { createAppwriteClient } from '../modules/appwrite/client';

const env = import.meta.env;

/** Публичные идентификаторы, не секреты. Без первых двух игра работает без аккаунтов. */
export const appwrite = env.VITE_APPWRITE_ENDPOINT && env.VITE_APPWRITE_PROJECT_ID
  ? createAppwriteClient({ endpoint: env.VITE_APPWRITE_ENDPOINT, projectId: env.VITE_APPWRITE_PROJECT_ID })
  : null;

export const auth = appwrite ? createAuth(appwrite) : null;

export const savesTable = {
  databaseId: env.VITE_APPWRITE_DATABASE_ID || 'game',
  tableId: env.VITE_APPWRITE_TABLE_ID || 'saves',
};
