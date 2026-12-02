import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const supabase = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
export const storageKind = () => supabase() ? 'Supabase' : 'SQLite';
let db;

function local() {
  if (!db) {
    const directory = process.env.VENTRA_DATA_DIR || join(process.cwd(), '.data');
    mkdirSync(directory, { recursive: true });
    db = new DatabaseSync(join(directory, 'ventra.sqlite'));
    db.exec(`PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS research (
        id TEXT PRIMARY KEY, created_at TEXT NOT NULL, payload TEXT NOT NULL
      );`);
  }
  return db;
}

async function remote(query, options = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const url = new URL('/rest/v1/ventra_research' + query, process.env.SUPABASE_URL);
  const response = await fetch(url, {
    ...options, headers, cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Supabase HTTP ' + response.status);
  return response.status === 204 || options.method === 'POST' ? undefined : response.json();
}

export async function listResearch() {
  const rows = supabase()
    ? await remote('?select=payload&order=created_at.desc&limit=100')
    : local().prepare('SELECT payload FROM research ORDER BY created_at DESC LIMIT 100').all();
  return rows.map(row => typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload);
}

export async function saveResearch(run) {
  if (supabase()) {
    await remote('', {
      method: 'POST',
      body: JSON.stringify({ id: run.id, created_at: run.createdAt, payload: run }),
    });
    return;
  }
  local().prepare('INSERT INTO research VALUES (?, ?, ?)').run(run.id, run.createdAt, JSON.stringify(run));
}
