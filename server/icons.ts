import fs from 'node:fs';
import path from 'node:path';
import { requestUser } from './auth/request';
import { readBody, sendJson, type Middleware } from './http';
import {
  getSharedIconsDir,
  getUserIconsDir,
  isSafeSegment,
  migrateLegacyWorkspace,
} from './workspace';

const ICON_NAME = /^[A-Za-z0-9._-]+\.(png|jpe?g|svg|webp)$/i;
const MAX_ICON_BYTES = 1_500_000;

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

/** True when `name` is a stored icon file name. */
export function isIconName(name: string): boolean {
  return isSafeSegment(name) && ICON_NAME.test(name);
}

/** Turn an upload name into a stored icon file name. */
export function storedIconName(raw: string): string | null {
  const base = path.basename(raw).trim();
  const extMatch = /\.(png|jpe?g|svg|webp)$/i.exec(base);
  if (!extMatch) return null;
  const ext = extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase();
  const stem = base
    .slice(0, -extMatch[0].length)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const name = `${stem || 'icon'}.${ext}`;
  return isIconName(name) ? name : null;
}

function iconsDir(shared: boolean, userId: string): string {
  return shared ? getSharedIconsDir() : getUserIconsDir(userId);
}

function decodeDataUrl(dataUrl: string): { bytes: Buffer; type: string } | null {
  const match = /^data:(image\/(?:png|jpeg|svg\+xml|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl
  );
  if (!match) return null;
  const bytes = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (bytes.length === 0 || bytes.length > MAX_ICON_BYTES) return null;
  return { bytes, type: match[1] };
}

/** List, read, and store company icons for the user or the shared library. */
export function createIconsMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    const mine = url === '/api/icons' || url.startsWith('/api/icons/');
    const shared = url === '/api/shared/icons' || url.startsWith('/api/shared/icons/');
    if (!mine && !shared) {
      next();
      return;
    }

    const user = requestUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Not authenticated.' });
      return;
    }

    migrateLegacyWorkspace();
    const dir = iconsDir(shared, user.id);
    const prefix = shared ? '/api/shared/icons' : '/api/icons';

    if (url === prefix && req.method === 'GET') {
      const items = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((name) => isIconName(name)).sort()
        : [];
      sendJson(res, 200, { items });
      return;
    }

    const match = new RegExp(`^${prefix}/([^/]+)$`).exec(url);
    if (!match) {
      sendJson(res, 404, { error: 'Unknown icon path.' });
      return;
    }
    const name = decodeURIComponent(match[1]);
    if (!isIconName(name)) {
      sendJson(res, 400, { error: 'Invalid icon name.' });
      return;
    }

    if (req.method === 'GET') {
      const file = path.join(dir, name);
      if (!fs.existsSync(file)) {
        sendJson(res, 404, { error: 'That icon is not in this workspace.' });
        return;
      }
      const ext = path.extname(name).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', CONTENT_TYPES[ext] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(file).pipe(res);
      return;
    }

    if (req.method === 'PUT') {
      if (shared) {
        sendJson(res, 405, { error: 'Upload icons into your own workspace.' });
        return;
      }
      void (async () => {
        try {
          const body = JSON.parse(await readBody(req, MAX_ICON_BYTES + 200_000)) as {
            dataUrl?: string;
          };
          const decoded = typeof body.dataUrl === 'string' ? decodeDataUrl(body.dataUrl) : null;
          if (!decoded) {
            sendJson(res, 400, { error: 'The logo needs to be an image.' });
            return;
          }
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, name), decoded.bytes);
          sendJson(res, 200, { name });
        } catch {
          sendJson(res, 400, { error: 'Could not save that icon.' });
        }
      })();
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed.' });
  };
}
