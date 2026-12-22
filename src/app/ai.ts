import { createRemoteProvider, localProvider, withFallback } from '../modules/ai';
import { appwrite } from './appwrite';

const env = import.meta.env;
const endpoint = env.VITE_APPWRITE_ENDPOINT, projectId = env.VITE_APPWRITE_PROJECT_ID, functionId = env.VITE_AI_FUNCTION_ID;

/** Все три значения — публичные идентификаторы, не секреты. Ключ DeepSeek живёт только в Appwrite Function. */
export const aiConfigured = Boolean(endpoint && projectId && functionId);

export const narrator = endpoint && projectId && functionId
  ? withFallback(createRemoteProvider({ endpoint, projectId, functionId, sessionHeaders: appwrite?.sessionHeaders }))
  : withFallback(localProvider, 'local');
