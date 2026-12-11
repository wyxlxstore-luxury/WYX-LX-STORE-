import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  handleAdminApi,
  handlePublicApi,
  type LocalAuthRecord,
  type LocalAuthStore,
  type ServerEnv,
} from './src/server/adminRouter.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');

async function readStoreMap(): Promise<Record<string, LocalAuthRecord>> {
  try {
    const raw = await fs.readFile(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, LocalAuthRecord>;
  } catch {
    return {};
  }
}

async function writeStoreMap(
  map: Record<string, LocalAuthRecord>
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(map, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

const nodeAuthStore: LocalAuthStore = {
  async getRecord(email: string): Promise<LocalAuthRecord | null> {
    const map = await readStoreMap();
    return map[email.toLowerCase()] || null;
  },
  async listRecords(): Promise<LocalAuthRecord[]> {
    const map = await readStoreMap();
    return Object.values(map);
  },
  async saveRecord(record: LocalAuthRecord): Promise<void> {
    const map = await readStoreMap();
    map[record.email.toLowerCase()] = record;
    await writeStoreMap(map);
  },
  async deleteRecord(email: string): Promise<void> {
    const map = await readStoreMap();
    delete map[email.toLowerCase()];
    await writeStoreMap(map);
  },
};

function toWebHeaders(raw: express.Request['headers']): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }
  return headers;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    '/api',
    express.raw({ type: '*/*', limit: '10mb' }),
    async (req, res) => {
      try {
        const host = req.headers.host || `127.0.0.1:${PORT}`;
        const url = `http://${host}${req.originalUrl}`;
        const hasBody =
          req.method !== 'GET' &&
          req.method !== 'HEAD' &&
          Buffer.isBuffer(req.body) &&
          req.body.length > 0;

        const webRequest = new Request(url, {
          method: req.method,
          headers: toWebHeaders(req.headers),
          body: hasBody ? new Uint8Array(req.body) : undefined,
        });

        const env = process.env as unknown as ServerEnv;
        const webResponse = req.originalUrl.startsWith('/api/admin/')
          ? await handleAdminApi(webRequest, env, nodeAuthStore)
          : await handlePublicApi(webRequest, env);

        res.status(webResponse.status);
        webResponse.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const buf = Buffer.from(await webResponse.arrayBuffer());
        res.send(buf);
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Erreur interne serveur.',
        });
      }
    }
  );

  app.get(['/admin', '/admin/'], (_req, res) => {
    res.redirect(302, '/admin.html');
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WYX LX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
