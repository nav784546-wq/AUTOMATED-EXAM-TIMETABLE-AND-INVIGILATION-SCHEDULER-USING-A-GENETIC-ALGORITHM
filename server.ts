import express from 'express';
import { spawn } from 'child_process';
import { Worker } from 'node:worker_threads';
import { X509Certificate, createVerify } from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const PYTHON_PORT = Number(process.env.BACKEND_PORT || 5000);
const isProd = process.env.NODE_ENV === 'production';

let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (parsed?.projectId) {
      firebaseProjectId = String(parsed.projectId);
    }
  }
} catch {
  // Ignore config read errors; verification will fail closed if projectId missing
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAt: Date.now() + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson(segment: string): Record<string, any> {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email: string }> {
  if (!firebaseProjectId) {
    throw new Error('Firebase project configuration is unavailable.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key ID.');
  }

  const certs = await getGooglePublicCerts();
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const cert = new X509Certificate(pem);
  const sigNorm = sigB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(sigNorm + '='.repeat((4 - (sigNorm.length % 4)) % 4), 'base64');
  if (!verifier.verify(cert.publicKey, sigBuf)) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseProjectId}`;
  if (payload?.aud !== firebaseProjectId || payload?.iss !== expectedIssuer) {
    throw new Error('Invalid token audience or issuer.');
  }
  if (typeof payload?.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Missing token subject.');
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Expired authentication token.');
  }
  if (typeof payload?.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issue time.');
  }

  return {
    uid: payload.sub.trim(),
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
  };
}

function isPublicApiRoute(method: string, pathWithoutQuery: string): boolean {
  if (method === 'OPTIONS') return true;
  if (method === 'GET' && pathWithoutQuery === '/api/health') return true;
  if (
    method === 'POST' &&
    [
      '/api/auth/forgot-password/request',
      '/api/auth/forgot-password/rollback',
      '/api/auth/forgot-password/validate-token',
      '/api/auth/forgot-password/consume-token',
      '/api/auth/audit/password-reset',
    ].includes(pathWithoutQuery)
  ) {
    return true;
  }
  return false;
}

const SPOOFABLE_ADMIN_HEADERS = new Set([
  'x-admin-email',
  'x-admin-uid',
  'x-verified-admin-email',
  'x-verified-admin-uid',
  'x-verified-mode',
]);

const HOP_BY_HOP_REQ_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'content-length',
]);

const HOP_BY_HOP_RES_HEADERS = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-encoding',
  'content-length',
]);

// Start Python backend process in background on PYTHON_PORT
console.log('[Backend] Spawning Python backend server on port', PYTHON_PORT);
const pythonProcess = spawn('python3', ['backend/server.py'], {
  cwd: __dirname,
  env: { ...process.env, BACKEND_PORT: String(PYTHON_PORT) },
  stdio: 'inherit',
});

pythonProcess.on('error', (err) => {
  console.error('[Backend] Failed to start Python process:', err);
});

process.on('exit', () => {
  pythonProcess.kill();
});

async function fetchWithStartupRetry(url: string, init: RequestInit, retries = 6): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fetch(url, init);
    } catch (err: any) {
      lastErr = err;
      const code = err?.cause?.code || err?.code;
      if (code === 'ECONNREFUSED' && attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 150));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function runGaInWorkerThread(workerData: Record<string, unknown>, timeoutMs = 30000): Promise<any> {
  return new Promise((resolve, reject) => {
    const workerPath = path.resolve(__dirname, 'src', 'workers', 'gaNodeWorker.mjs');
    const worker = new Worker(workerPath, { workerData });
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate().catch(() => {});
      reject(new Error('GA worker thread timed out.'));
    }, timeoutMs);

    worker.on('message', (msg: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (msg?.ok) {
        resolve(msg.result);
      } else {
        reject(new Error(msg?.error || 'GA worker thread execution failed.'));
      }
    });

    worker.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    worker.on('exit', (code) => {
      if (!settled && code !== 0) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`GA worker thread exited unexpectedly with code ${code}.`));
      }
    });
  });
}

// Enforce authentication & strip spoofable identity headers across protected /api/* routes
app.use('/api', async (req, res, next) => {
  for (const hdr of SPOOFABLE_ADMIN_HEADERS) {
    delete req.headers[hdr];
  }

  const cleanPath = (req.originalUrl || req.url || '').split('?')[0];
  if (isPublicApiRoute(req.method, cleanPath)) {
    next();
    return;
  }

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token is empty.' });
      return;
    }
    try {
      const verified = await verifyFirebaseIdToken(token);
      req.headers['x-verified-admin-uid'] = verified.uid;
      req.headers['x-admin-uid'] = verified.uid;
      if (verified.email) {
        req.headers['x-verified-admin-email'] = verified.email;
        req.headers['x-admin-email'] = verified.email;
      }
      req.headers['x-verified-mode'] = 'firebase';
      next();
      return;
    } catch (err: any) {
      res.status(401).json({ error: err?.message || 'Unauthorized: Invalid authentication token.' });
      return;
    }
  }

  if (!isProd && req.headers['x-preview-autostart'] === '1') {
    req.headers['x-verified-mode'] = 'preview-autostart';
    next();
    return;
  }

  res.status(401).json({ error: 'Authentication required to access this API endpoint.' });
});

// Dedicated Node Worker Thread logic service for GA constraints & optimization
app.post('/api/ga/optimize', express.json({ limit: '5mb' }), async (req, res) => {
  try {
    const body = req.body || {};
    let { exams, subjects, halls, faculty, students, departments, config = {} } = body;

    if (!Array.isArray(subjects) || !Array.isArray(halls) || !Array.isArray(faculty)) {
      const [subRes, hallRes, facRes, stuRes, deptRes] = await Promise.all([
        fetchWithStartupRetry(`http://127.0.0.1:${PYTHON_PORT}/api/subjects`, { method: 'GET' }),
        fetchWithStartupRetry(`http://127.0.0.1:${PYTHON_PORT}/api/halls`, { method: 'GET' }),
        fetchWithStartupRetry(`http://127.0.0.1:${PYTHON_PORT}/api/faculty`, { method: 'GET' }),
        fetchWithStartupRetry(`http://127.0.0.1:${PYTHON_PORT}/api/students`, { method: 'GET' }),
        fetchWithStartupRetry(`http://127.0.0.1:${PYTHON_PORT}/api/departments`, { method: 'GET' }),
      ]);
      subjects = await subRes.json();
      halls = await hallRes.json();
      faculty = await facRes.json();
      students = await stuRes.json();
      departments = await deptRes.json();
    }

    if (!Array.isArray(students)) students = [];
    if (!Array.isArray(departments)) departments = [];
    if (!Array.isArray(exams) || exams.length === 0) {
      exams = (subjects || []).map((s: any) => ({
        id: `exam-${s.id}`,
        subjectId: s.id,
        durationMinutes: 180,
      }));
    }

    if (subjects.length === 0 || halls.length === 0 || faculty.length === 0) {
      res.status(400).json({ error: 'Subjects, halls, and faculty are required to run GA optimization.' });
      return;
    }

    const normalizedConfig = {
      ...(config && typeof config === 'object' ? config : {}),
      availableDates:
        Array.isArray(config?.availableDates) && config.availableDates.length > 0
          ? config.availableDates
          : [
              '2026-11-16',
              '2026-11-17',
              '2026-11-18',
              '2026-11-19',
              '2026-11-20',
              '2026-11-21',
              '2026-11-22',
              '2026-11-23',
              '2026-11-24',
              '2026-11-25',
            ],
    };

    const result = await runGaInWorkerThread({
      exams,
      subjects,
      halls,
      faculty,
      students,
      departments,
      config: normalizedConfig,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[GA Worker Service] Error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Server GA worker optimization failed.',
    });
  }
});

// Proxy /api/* requests to Python backend
app.use('/api', async (req, res) => {
  const targetUrl = `http://127.0.0.1:${PYTHON_PORT}/api${req.url}`;
  try {
    const headers: Record<string, string> = {};
    for (const [key, val] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (HOP_BY_HOP_REQ_HEADERS.has(lower)) continue;
      if (typeof val === 'string') {
        headers[key] = val;
      } else if (Array.isArray(val) && val.length > 0) {
        headers[key] = val.join(', ');
      }
    }

    const init: RequestInit = {
      method: req.method,
      headers,
    };

    if (!['GET', 'HEAD'].includes(req.method)) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      }
      if (chunks.length > 0) {
        init.body = Buffer.concat(chunks);
      }
    }

    const response = await fetchWithStartupRetry(targetUrl, init);
    res.status(response.status);
    response.headers.forEach((v, k) => {
      if (!HOP_BY_HOP_RES_HEADERS.has(k.toLowerCase())) {
        res.setHeader(k, v);
      }
    });

    const buffer = await response.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error(`[Proxy] Failed to route ${req.method} ${req.originalUrl}:`, err);
    res.status(503).json({ error: 'Backend server starting up or unavailable' });
  }
});

// Dev server: mount Vite middlewares
if (!isProd) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  // Production static file serving
  app.use(express.static(path.resolve(__dirname, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[ExamGrid] Full-stack application running at http://localhost:${PORT}`);
});
