import { AppwriteError, type AppwriteClient } from '../appwrite/client';
import type { GameSave } from './index';
import { parseSave } from './local';

/** game = null: строка есть, но прочитать её нельзя (повреждена или от новой версии игры). Её не трогаем. */
export interface RemoteEntry { id: string; game: GameSave | null }

export interface RemoteSaves {
  list(): Promise<RemoteEntry[]>;
  get(id: string): Promise<RemoteEntry | null>;
  create(game: GameSave): Promise<void>;
  update(game: GameSave): Promise<void>;
  remove(id: string): Promise<void>;
}

const PAGE = 100;

interface Row { $id: string; $permissions?: string[]; data?: string }

function entry(row: Row): RemoteEntry {
  try {
    const game = parseSave(JSON.parse(row.data ?? 'null'));
    return { id: row.$id, game: game && game.id === row.$id ? game : null };
  } catch {
    return { id: row.$id, game: null };
  }
}

/** Одна компания = одна строка таблицы с колонкой data (JSON). Доступ к строке есть только у владельца. */
export function createRemoteSaves(client: AppwriteClient, cfg: { databaseId: string; tableId: string }, userId: string): RemoteSaves {
  const rows = `/tablesdb/${encodeURIComponent(cfg.databaseId)}/tables/${encodeURIComponent(cfg.tableId)}/rows`;
  const one = (id: string) => `${rows}/${encodeURIComponent(id)}`;
  const owner = `user:${userId}`;
  // Даже если права таблицы настроены слишком широко, чужие компании в игру не попадут
  const mine = (r: Row) => !r.$permissions || r.$permissions.some((p) => p.includes(`"${owner}"`));
  return {
    async list() {
      // Читаем все страницы: компания, не попавшая в список, считалась бы удалённой на другом устройстве
      const all: Row[] = [];
      for (let after = ''; ;) {
        const queries = [{ method: 'limit', values: [PAGE] }, ...(after ? [{ method: 'cursorAfter', values: [after] }] : [])];
        const params = queries.map((q, i) => `queries[${i}]=${encodeURIComponent(JSON.stringify(q))}`).join('&');
        const res = await client.request<{ rows: Row[] }>('GET', `${rows}?${params}`);
        all.push(...res.rows);
        if (res.rows.length < PAGE) return all.filter(mine).map(entry);
        after = res.rows[res.rows.length - 1]!.$id;
      }
    },
    async get(id) {
      try {
        const row = await client.request<Row>('GET', one(id));
        return mine(row) ? entry(row) : null;
      } catch (e) {
        if (e instanceof AppwriteError && e.status === 404 && e.type === 'row_not_found') return null;
        throw e;
      }
    },
    async create(game) {
      await client.request('POST', rows, {
        rowId: game.id,
        data: { data: JSON.stringify(game) },
        permissions: [`read("${owner}")`, `update("${owner}")`, `delete("${owner}")`],
      });
    },
    async update(game) {
      await client.request('PATCH', one(game.id), { data: { data: JSON.stringify(game) } });
    },
    async remove(id) {
      await client.request('DELETE', one(id));
    },
  };
}
