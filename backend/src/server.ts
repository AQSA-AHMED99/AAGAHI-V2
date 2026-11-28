import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import mammoth from 'mammoth';
import {
  db,
  isPostgres,
  pool,
  dbQuery,
  dbQueryOne,
  dbRun,
  dbExec,
  initSchema,
  hashPassword,
  verifyPassword,
  newId,
  logAudit,
  logDocumentIntegrityEvent,
  UPLOAD_ROOT,
} from './db.ts';
import { seedKnowledgeBase, seedDemoData } from './seed.ts';
import {
  runCitizenHelpDesk,
  analyzeUploadedDocument,
  runVerifiedLegalResearch,
  generatePreliminaryDraft,
  transcribeVoiceAudio,
  synthesizeSpeechAudio,
} from './ai.ts';
import { searchLegalCorpus, rebuildSourceChunks } from './rag.ts';
import { isOfficialSearchConfigured } from './search.ts';
import { GOVERNMENT_SERVICES_SEED, PAKISTAN_LEGAL_CORPUS } from './corpus.ts';

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'citizen' | 'lawyer' | 'admin';
  preferred_language: 'en' | 'ur' | 'roman';
  province: string;
  city: string;
  is_demo: number;
  created_at: string;
}

interface AuthRequest extends Request {
  user?: AuthUser;
  token?: string;
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.webp', '.txt']);
const DEMO_MODE_ENABLED =
  process.env.NODE_ENV !== 'production' || process.env.AAGAHI_DEMO_MODE === 'true';
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
  'image/jpeg',
  'image/pjpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/octet-stream',
  '',
]);

const EXT_TO_CANONICAL_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
};

function decodeTextBuffer(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.from(buf.subarray(2));
    swapped.swap16();
    return swapped.toString('utf16le');
  }
  return buf.toString('utf8').replace(/^\uFEFF/, '');
}

function verifyMagicBytes(ext: string, buf: Buffer): string | null {
  if (!buf || buf.length === 0) return 'Uploaded file is empty.';
  if (ext === '.pdf') {
    if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return 'File extension is .pdf, but file header is not a valid PDF document.';
    }
  } else if (ext === '.png') {
    if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      return 'File extension is .png, but file header is not a valid PNG image.';
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (buf.length < 3 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return 'File extension is JPEG, but file header is not a valid JPEG image.';
    }
  } else if (ext === '.webp') {
    if (
      buf.length < 12 ||
      buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buf.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      return 'File extension is .webp, but file header is not a valid WebP image.';
    }
  } else if (ext === '.docx') {
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      return 'File extension is .docx, but file is not a valid DOCX archive.';
    }
  } else if (ext === '.txt') {
    const isUtf16 =
      buf.length >= 2 &&
      ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff));
    if (!isUtf16) {
      const sample = buf.subarray(0, Math.min(buf.length, 4096));
      if (sample.includes(0x00)) {
        return 'Uploaded .txt file appears to be binary rather than plain text.';
      }
    }
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(mime)) {
      return cb(new Error('Unsupported file type. Allowed: PDF, DOCX, JPG, JPEG, PNG, WEBP, TXT.'));
    }
    cb(null, true);
  },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

function formatUser(row: AuthUser) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    preferredLanguage: row.preferred_language,
    province: row.province,
    city: row.city,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
}

async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  await dbRun('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [
    token,
    userId,
    expiresAt,
    new Date().toISOString(),
  ]);
  return token;
}

async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const row = await dbQueryOne<AuthUser & { expires_at: string | Date }>(
      `SELECT u.*, s.expires_at FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
      [token]
    );

    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    req.user = row;
    req.token = token;
    next();
  } catch {
    res.status(500).json({ error: 'Session verification failed.' });
  }
}

function requireRole(...roles: Array<'citizen' | 'lawyer' | 'admin'>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to access this workspace.' });
      return;
    }
    next();
  };
}

function requireRealAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin' || req.user.is_demo) {
    res.status(403).json({ error: 'This operation is restricted to a real administrator account.' });
    return;
  }
  next();
}

function safeUploadPath(fileName: string): string {
  const cleanName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const target = path.resolve(UPLOAD_ROOT, `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${cleanName}`);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid file path.');
  }
  return target;
}

const rateLimitBuckets = new Map<string, number[]>();

function createRateLimiter(prefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${prefix}:${req.ip || 'local'}`;
    const now = Date.now();
    const history = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests in a short period. Please wait a moment and try again.',
      });
      return;
    }
    history.push(now);
    rateLimitBuckets.set(key, history);
    if (rateLimitBuckets.size > 5000) {
      rateLimitBuckets.clear();
    }
    next();
  };
}

const authRateLimiter = createRateLimiter('auth', 30, 10 * 60 * 1000);
const aiRateLimiter = createRateLimiter('ai', 40, 5 * 60 * 1000);
const locationRateLimiter = createRateLimiter('location', 5, 15 * 60 * 1000);

async function startServer() {
  await initSchema();
  await seedKnowledgeBase();
  if (!isPostgres) {
    seedDemoData(false);
  }
  await dbRun('DELETE FROM sessions WHERE expires_at < ?', [new Date().toISOString()]);

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Baseline security headers & CORS origin guard
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(self)');

    const origin = req.headers.origin;
    if (origin) {
      try {
        const originUrl = new URL(origin);
        const originHost = originUrl.host;
        const reqHost = req.headers.host || '';

        const allowedHosts = new Set<string>();
        if (reqHost) allowedHosts.add(reqHost);

        const frontendEnv = [process.env.FRONTEND_URL, process.env.VITE_FRONTEND_URL]
          .filter(Boolean)
          .join(',');
        for (const raw of frontendEnv.split(',')) {
          const trimmed = raw.trim();
          if (!trimmed) continue;
          try {
            const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
            allowedHosts.add(parsed.host);
          } catch {}
        }

        if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
          try {
            const appUrl = new URL(process.env.APP_URL.includes('://') ? process.env.APP_URL : `https://${process.env.APP_URL}`);
            allowedHosts.add(appUrl.host);
          } catch {}
        }

        const isLocal =
          originHost.startsWith('localhost:') ||
          originHost.startsWith('127.0.0.1:') ||
          originHost === 'localhost' ||
          originHost === '127.0.0.1';

        const isAllowed = isLocal || allowedHosts.has(originHost);

        if (isAllowed) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader(
            'Access-Control-Allow-Methods',
            'GET, POST, PUT, PATCH, DELETE, OPTIONS'
          );
          res.setHeader(
            'Access-Control-Allow-Headers',
            'Content-Type, Authorization, X-Requested-With, Accept, Origin'
          );
        } else if (req.path.startsWith('/api/')) {
          res.status(403).json({ error: 'Cross-origin API access denied.' });
          return;
        }
      } catch {
        if (req.path.startsWith('/api/')) {
          res.status(403).json({ error: 'Invalid Origin header.' });
          return;
        }
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      serpApiConfigured: isOfficialSearchConfigured(),
      locationGeocodingConfigured: Boolean(process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/location/reverse-geocode', authMiddleware, locationRateLimiter, async (req: AuthRequest, res) => {
    const latitude = req.body?.latitude;
    const longitude = req.body?.longitude;
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      res.status(400).json({ error: 'A valid latitude and longitude are required.' });
      return;
    }

    const apiKey = process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'Current-location lookup is not configured. You can still update your profile location manually.' });
      return;
    }

    const roundedLatitude = (Math.round(latitude * 100) / 100).toFixed(2);
    const roundedLongitude = (Math.round(longitude * 100) / 100).toFixed(2);
    const lookupUrl = new URL('https://geocode.googleapis.com/v4/geocode/location');
    lookupUrl.searchParams.set('location.latitude', roundedLatitude);
    lookupUrl.searchParams.set('location.longitude', roundedLongitude);

    let response: globalThis.Response;
    let result: {
      results?: Array<{
        addressComponents?: Array<{ longText?: string; types?: string[] }>;
      }>;
    };
    try {
      response = await fetch(lookupUrl, {
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.addressComponents',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) {
        res.status(502).json({ error: 'The location provider could not complete the lookup. Please try again or set your city in Profile & Settings.' });
        return;
      }
      result = await response.json() as typeof result;
    } catch {
      res.status(502).json({ error: 'The location provider is unavailable. Please try again or set your city in Profile & Settings.' });
      return;
    }

    const addressComponents = result.results?.[0]?.addressComponents || [];
    const findComponent = (type: string) =>
      addressComponents.find((component) => component.types?.includes(type))?.longText || '';
    const city =
      findComponent('locality') ||
      findComponent('postal_town') ||
      findComponent('administrative_area_level_2');
    const province = findComponent('administrative_area_level_1');
    const country = findComponent('country');

    if (!city && !province) {
      res.status(404).json({ error: 'The location provider could not identify a city. You can set it manually in Profile & Settings.' });
      return;
    }
    res.json({ city, province, country, provider: 'Google Maps' });
  });

  // --- AUTHENTICATION ---
  app.get('/api/auth/admin-status', async (_req, res) => {
    const envPassSet = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    const realAdmin = await dbQueryOne('SELECT id FROM users WHERE role = ? AND is_demo = 0 LIMIT 1', ['admin']);
    res.json({
      adminClaimed: Boolean(realAdmin),
      envPasscodeConfigured: envPassSet,
    });
  });

  app.post('/api/auth/claim-admin', authRateLimiter, async (req, res) => {
    const { email, name, password, passcode } = req.body ?? {};
    const envPass = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const realAdmin = await dbQueryOne('SELECT id FROM users WHERE role = ? AND is_demo = 0 LIMIT 1', ['admin']);

    if (envPass) {
      const provided = String(passcode || '');
      const a = Buffer.from(provided);
      const b = Buffer.from(envPass);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid admin bootstrap passcode.' });
        return;
      }
    } else if (realAdmin) {
      res.status(409).json({ error: 'An administrator account has already been claimed. Please log in normally.' });
      return;
    }

    if (!email || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Valid email and password (minimum 8 characters) are required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await dbQueryOne('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = newId('usr');
    const now = new Date().toISOString();
    await dbRun(
      `INSERT INTO users (id, email, name, password_hash, role, preferred_language, province, city, is_demo, created_at)
       VALUES (?, ?, ?, ?, 'admin', 'en', 'Federal / ICT', 'Islamabad', 0, ?)`,
      [id, cleanEmail, String(name || 'Platform Administrator').trim(), hashPassword(String(password)), now]
    );

    const user = await dbQueryOne<AuthUser>('SELECT * FROM users WHERE id = ?', [id]);
    const token = await createSession(id);
    logAudit(id, 'admin', 'admin_claimed', 'user', id, 'First-run administrator bootstrap');
    res.status(201).json({ token, user: user ? formatUser(user) : undefined });
  });

async function sendBrevoOtpEmail(
  recipientEmail: string,
  recipientName: string,
  otpCode: string,
  expiryMinutes: number = 10
): Promise<{ sent: boolean; devMode?: boolean }> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'AAGAHI Legal Platform';

  if (!apiKey || !senderEmail) {
    console.log(`[AUTH OTP DEV MODE] Brevo credentials not set. Verification OTP for ${recipientEmail}: ${otpCode}`);
    return { sent: false, devMode: true };
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: recipientEmail, name: recipientName || recipientEmail }],
      subject: `AAGAHI Verification Code: ${otpCode}`,
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #D4DDD8; border-radius: 12px; background-color: #ffffff;">
          <h2 style="color: #075B43; margin-top: 0; font-size: 22px;">AAGAHI Account Verification</h2>
          <p style="color: #17231F; font-size: 14px; line-height: 1.6;">Hello <strong>${recipientName || 'Citizen'}</strong>,</p>
          <p style="color: #17231F; font-size: 14px; line-height: 1.6;">Your 6-digit one-time verification code to complete your registration is:</p>
          <div style="margin: 24px 0; text-align: center;">
            <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #075B43; background: #EAF5EF; padding: 12px 28px; border-radius: 8px; border: 1px dashed #075B43;">${otpCode}</span>
          </div>
          <p style="color: #68766F; font-size: 13px; line-height: 1.5;">This verification code expires in <strong>${expiryMinutes} minutes</strong>. Do not share this code with anyone.</p>
          <hr style="border: none; border-top: 1px solid #E1E7E4; margin: 20px 0;" />
          <p style="color: #8C9993; font-size: 11px; margin: 0;">AAGAHI — Citizen Legal &amp; Government Assistance Platform for Pakistan</p>
        </div>
      `,
      textContent: `Your AAGAHI verification code is: ${otpCode}\nValid for ${expiryMinutes} minutes. If you did not request this code, please ignore this email.`,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error('Brevo API email dispatch error:', response.status, errorBody);
    throw new Error(`Failed to send verification email via Brevo (${response.status}). Please check Brevo configuration.`);
  }

  return { sent: true };
}

  app.post('/api/auth/request-otp', authRateLimiter, async (req, res) => {
    const { email, name, password, role, province, city, preferredLanguage, barCouncilNo, practiceAreas } = req.body ?? {};
    if (!email || !name || !password || String(password).length < 6) {
      res.status(400).json({ error: 'Name, email, and password (at least 6 characters) are required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const existing = await dbQueryOne('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const cleanRole = role === 'lawyer' ? 'lawyer' : 'citizen';
    const otpCode = Math.floor(100000 + crypto.randomInt(900000)).toString();
    const expiryMinutes = Math.max(1, Number(process.env.OTP_EXPIRY_MINUTES || 10));
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    const payload = {
      email: cleanEmail,
      name: String(name).trim(),
      password: String(password),
      role: cleanRole,
      province: String(province || '').trim().slice(0, 80),
      city: String(city || '').trim().slice(0, 80),
      preferredLanguage: preferredLanguage === 'ur' || preferredLanguage === 'roman' ? preferredLanguage : 'en',
      barCouncilNo: barCouncilNo ? String(barCouncilNo).trim() : '',
      practiceAreas: Array.isArray(practiceAreas) && practiceAreas.length ? practiceAreas : ['Civil Matters'],
    };

    await dbRun(`
      INSERT INTO email_otps (email, otp_code, expires_at, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        otp_code = excluded.otp_code,
        expires_at = excluded.expires_at,
        payload_json = excluded.payload_json,
        created_at = excluded.created_at
    `, [cleanEmail, otpCode, expiresAt, JSON.stringify(payload), now]);

    try {
      const emailResult = await sendBrevoOtpEmail(cleanEmail, payload.name, otpCode, expiryMinutes);
      res.json({
        ok: true,
        message: 'A 6-digit verification code has been sent to your email.',
        expiresAt,
        ...(emailResult.devMode ? { devOtp: otpCode } : {}),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to send verification email via Brevo.' });
    }
  });

  app.post('/api/auth/verify-otp', authRateLimiter, async (req, res) => {
    const { email, otpCode } = req.body ?? {};
    if (!email || !otpCode) {
      res.status(400).json({ error: 'Email and 6-digit verification code are required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanOtp = String(otpCode).trim();

    const otpRow = (await dbQueryOne('SELECT * FROM email_otps WHERE email = ?', [cleanEmail])) as {
      email: string;
      otp_code: string;
      expires_at: string;
      payload_json: string;
    } | undefined;

    if (!otpRow || otpRow.otp_code !== cleanOtp) {
      res.status(400).json({ error: 'Invalid verification code. Please check your email and try again.' });
      return;
    }

    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
      return;
    }

    const existing = await dbQueryOne('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      await dbRun('DELETE FROM email_otps WHERE email = ?', [cleanEmail]);
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    let payload: {
      name: string;
      password: string;
      role: 'citizen' | 'lawyer';
      province: string;
      city: string;
      preferredLanguage: string;
      barCouncilNo?: string;
      practiceAreas?: string[];
    };

    try {
      payload = JSON.parse(otpRow.payload_json);
    } catch {
      res.status(400).json({ error: 'Corrupt registration data. Please restart registration.' });
      return;
    }

    const id = newId('usr');
    const now = new Date().toISOString();

    await dbRun(
      `INSERT INTO users (id, email, name, password_hash, role, preferred_language, province, city, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        id,
        cleanEmail,
        payload.name,
        hashPassword(payload.password),
        payload.role,
        payload.preferredLanguage,
        payload.province,
        payload.city,
        now,
      ]
    );

    if (payload.role === 'lawyer') {
      const hasBarNo = Boolean(payload.barCouncilNo && payload.barCouncilNo.length > 2);
      await dbRun(
        `INSERT INTO lawyer_profiles (
          id, user_id, full_name, bar_council_no, province, city, practice_areas_json,
          languages_json, consultation_mode, experience_years, verification_status, bio, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          newId('lp'),
          id,
          payload.name,
          payload.barCouncilNo || '',
          payload.province,
          payload.city,
          JSON.stringify(payload.practiceAreas || ['Civil Matters']),
          JSON.stringify(['Urdu', 'English']),
          'Online & In-Person',
          null,
          hasBarNo ? 'pending' : 'incomplete',
          '',
        ]
      );
    }

    await dbRun('DELETE FROM email_otps WHERE email = ?', [cleanEmail]);

    const user = (await dbQueryOne('SELECT * FROM users WHERE id = ?', [id])) as unknown as AuthUser;
    const token = await createSession(id);
    logAudit(id, payload.role, 'user_registered', 'user', id, `Registered with verified email: ${cleanEmail}`);
    res.status(201).json({ token, user: formatUser(user) });
  });

  app.post('/api/auth/register', authRateLimiter, async (req, res) => {
    const { email, name, password, role, province, city, preferredLanguage, barCouncilNo, practiceAreas } = req.body ?? {};
    if (!email || !name || !password || String(password).length < 6) {
      res.status(400).json({ error: 'Name, email, and password (at least 6 characters) are required.' });
      return;
    }
    const cleanRole = role === 'lawyer' ? 'lawyer' : 'citizen';
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await dbQueryOne('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = newId('usr');
    const now = new Date().toISOString();
    const lang = preferredLanguage === 'ur' || preferredLanguage === 'roman' ? preferredLanguage : 'en';
    const prov = String(province || '').trim().slice(0, 80);
    const cty = String(city || '').trim().slice(0, 80);

    await dbRun(
      `INSERT INTO users (id, email, name, password_hash, role, preferred_language, province, city, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, cleanEmail, String(name).trim(), hashPassword(String(password)), cleanRole, lang, prov, cty, now]
    );

    if (cleanRole === 'lawyer') {
      const hasBarNo = Boolean(barCouncilNo && String(barCouncilNo).trim().length > 2);
      await dbRun(
        `INSERT INTO lawyer_profiles (
          id, user_id, full_name, bar_council_no, province, city, practice_areas_json,
          languages_json, consultation_mode, experience_years, verification_status, bio, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          newId('lp'),
          id,
          String(name).trim(),
          String(barCouncilNo || '').trim(),
          prov,
          cty,
          JSON.stringify(Array.isArray(practiceAreas) && practiceAreas.length ? practiceAreas : ['Civil Matters']),
          JSON.stringify(['Urdu', 'English']),
          'Online & In-Person',
          null,
          hasBarNo ? 'pending' : 'incomplete',
          '',
        ]
      );
    }

    const user = (await dbQueryOne('SELECT * FROM users WHERE id = ?', [id])) as unknown as AuthUser;
    const token = await createSession(id);
    logAudit(id, cleanRole, 'user_registered', 'user', id);
    res.status(201).json({ token, user: formatUser(user) });
  });

  app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const user = (await dbQueryOne('SELECT * FROM users WHERE email = ?', [cleanEmail])) as (AuthUser & { password_hash: string }) | undefined;
    if (!user || !verifyPassword(String(password), user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = await createSession(user.id);
    res.json({ token, user: formatUser(user) });
  });

  app.post('/api/auth/demo-login', async (req, res) => {
    const { role } = req.body ?? {};
    if (role === 'admin' && !DEMO_MODE_ENABLED) {
      res.status(403).json({
        error: 'Demo administrator access is disabled in production. Use a claimed administrator account.',
      });
      return;
    }
    const targetId =
      role === 'lawyer'
        ? 'demo_lawyer_1'
        : role === 'admin'
        ? 'demo_admin_1'
        : 'demo_citizen_1';
    if (!isPostgres) seedDemoData(false);
    const user = (await dbQueryOne('SELECT * FROM users WHERE id = ?', [targetId])) as AuthUser | undefined;
    if (!user) {
      res.status(500).json({ error: 'Demo profile could not be initialized.' });
      return;
    }
    const token = await createSession(user.id);
    res.json({ token, user: formatUser(user) });
  });

  app.post('/api/auth/logout', authMiddleware, async (req: AuthRequest, res) => {
    if (req.token) {
      await dbRun('DELETE FROM sessions WHERE token = ?', [req.token]);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', authMiddleware, (req: AuthRequest, res) => {
    res.json({ user: formatUser(req.user!) });
  });

  app.patch('/api/auth/profile', authMiddleware, async (req: AuthRequest, res) => {
    const { name, preferredLanguage, province, city } = req.body ?? {};
    const u = req.user!;
    const lang = preferredLanguage === 'ur' || preferredLanguage === 'roman' || preferredLanguage === 'en' ? preferredLanguage : u.preferred_language;
    await dbRun('UPDATE users SET name = ?, preferred_language = ?, province = ?, city = ? WHERE id = ?', [
      name ? String(name).trim() : u.name,
      lang,
      province ? String(province).trim() : u.province,
      city ? String(city).trim() : u.city,
      u.id,
    ]);
    const updated = (await dbQueryOne('SELECT * FROM users WHERE id = ?', [u.id])) as unknown as AuthUser;
    res.json({ user: formatUser(updated) });
  });

  app.delete('/api/auth/account', authMiddleware, async (req: AuthRequest, res) => {
    if (req.user!.is_demo) {
      res.status(403).json({ error: 'Demo accounts cannot be deleted. Use Reset Demo Data instead.' });
      return;
    }
    const uid = req.user!.id;
    const docs = (await dbQuery('SELECT stored_path FROM documents WHERE user_id = ?', [uid])) as Array<{ stored_path: string }>;
    for (const d of docs) {
      if (d.stored_path && d.stored_path.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(d.stored_path)) {
        try {
          fs.unlinkSync(d.stored_path);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    logAudit(uid, req.user!.role, 'account_deleted', 'user', uid, 'Self-service account & data removal');
    await dbRun('DELETE FROM users WHERE id = ?', [uid]);
    res.json({ ok: true });
  });

  app.post('/api/demo/reset', authMiddleware, async (req: AuthRequest, res) => {
    if (!req.user!.is_demo) {
      res.status(403).json({ error: 'Demo reset is only available inside Demo Mode.' });
      return;
    }
    seedDemoData(true);
    const user = (await dbQueryOne('SELECT * FROM users WHERE id = ?', [req.user!.id])) as unknown as AuthUser;
    const token = await createSession(user.id);
    res.json({ ok: true, token, user: formatUser(user) });
  });

  app.post('/api/impact/event', authMiddleware, async (req: AuthRequest, res) => {
    const allowedEvents = new Set([
      'guidance_started',
      'document_uploaded',
      'document_fields_confirmed',
      'legal_source_retrieved',
      'action_plan_saved',
      'task_completed',
      'government_service_saved',
      'case_brief_generated',
      'consultation_requested',
      'demo_journey_started',
    ]);
    const eventName = String(req.body?.eventName || '').trim();
    if (!allowedEvents.has(eventName)) {
      res.status(400).json({ error: 'Unsupported impact event.' });
      return;
    }
    const moduleName = String(req.body?.module || 'unknown').trim().slice(0, 64);
    const metadata = req.body?.metadata && typeof req.body.metadata === 'object'
      ? JSON.stringify(Object.fromEntries(
          Object.entries(req.body.metadata)
            .slice(0, 8)
            .map(([key, value]) => [key.slice(0, 32), typeof value === 'string' ? value.slice(0, 160) : value])
        ))
      : '{}';
    await dbRun(
      'INSERT INTO impact_events (id, user_id, event_name, module, is_demo, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [newId('imp'), req.user!.id, eventName, moduleName, req.user!.is_demo ? 1 : 0, metadata, new Date().toISOString()]
    );
    res.status(201).json({ ok: true });
  });

  // --- DASHBOARD SUMMARY ---
  app.get('/api/dashboard', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.id;
      const activeCases = (await dbQuery("SELECT * FROM cases WHERE user_id = ? AND status NOT IN ('Closed') ORDER BY updated_at DESC", [uid])) as Array<Record<string, unknown>>;
      const docCountRow = (await dbQueryOne('SELECT COUNT(*) as c FROM documents WHERE user_id = ?', [uid])) as { c: number } | undefined;
      const documentsCount = Number(docCountRow?.c || 0);

      const draftCountRow = (await dbQueryOne("SELECT COUNT(*) as c FROM drafts WHERE user_id = ? AND status != 'lawyer_reviewed'", [uid])) as { c: number } | undefined;
      const draftsAwaiting = Number(draftCountRow?.c || 0);

      const tasks = (await dbQuery(
        `SELECT t.*, c.title as case_title FROM case_tasks t
         LEFT JOIN cases c ON c.id = t.case_id
         WHERE t.user_id = ? ORDER BY t.status ASC, t.due_date ASC LIMIT 10`,
        [uid]
      )) as Array<Record<string, unknown>>;

      const reminders = (await dbQuery(
        `SELECT r.*, c.title as case_title FROM reminders r
         LEFT JOIN cases c ON c.id = r.case_id
         WHERE r.user_id = ? AND r.status NOT IN ('completed', 'cancelled')
         ORDER BY r.due_date ASC LIMIT 8`,
        [uid]
      )) as Array<Record<string, unknown>>;

      const recentEvents = (await dbQuery(
        `SELECT e.*, c.title as case_title FROM case_events e
         JOIN cases c ON c.id = e.case_id
         WHERE c.user_id = ? ORDER BY e.created_at DESC LIMIT 8`,
        [uid]
      )) as Array<Record<string, unknown>>;

      res.json({
        stats: {
          activeCasesCount: activeCases.length,
          savedDocumentsCount: documentsCount,
          pendingTasksCount: (tasks as Array<{ status: string }>).filter((t) => t.status === 'pending').length,
          confirmedRemindersCount: (reminders as Array<{ user_confirmed: number }>).filter((r) => Number(r.user_confirmed) === 1).length,
          draftsAwaitingCount: draftsAwaiting,
        },
        activeCases: activeCases.slice(0, 4),
        tasks,
        reminders,
        recentEvents,
      });
    } catch (err) {
      console.error('[Dashboard Error]', err);
      res.status(500).json({ error: 'Unable to load dashboard data.' });
    }
  });

  // --- ASK AAGAHI (CITIZEN HELP DESK) ---
  app.get('/api/conversations', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const rows = await dbQuery('SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC', [req.user!.id]);
      res.json({ conversations: rows });
    } catch (err) {
      console.error('[Conversations Error]', err);
      res.json({ conversations: [] });
    }
  });

  app.get('/api/conversations/:id/messages', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const conv = await dbQueryOne('SELECT * FROM conversations WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      const msgs = (await dbQuery('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC', [req.params.id])) as Array<Record<string, unknown>>;
      res.json({
        conversation: conv,
        messages: msgs.map((m) => ({
          id: m.id,
          conversationId: m.conversation_id,
          role: m.role,
          content: m.content,
          structured: m.structured_json ? JSON.parse(String(m.structured_json)) : null,
          createdAt: m.created_at,
        })),
      });
    } catch (err) {
      console.error('[Conversation Messages Error]', err);
      res.status(500).json({ error: 'Unable to load messages.' });
    }
  });

  app.post('/api/ask', authMiddleware, aiRateLimiter, async (req: AuthRequest, res) => {
    try {
      const { conversationId, message, language, jurisdiction, documentId } = req.body ?? {};
      const cleanMessage = String(message || '').trim();
      if (!cleanMessage) {
        res.status(400).json({ error: 'Please enter or speak your question first.' });
        return;
      }
      const uid = req.user!.id;
      const lang: 'en' | 'ur' | 'roman' =
        language === 'ur' || language === 'roman' ? language : 'en';
      let convId = conversationId ? String(conversationId) : '';
      let isNewConv = false;

      if (convId) {
        const owned = await dbQueryOne('SELECT id FROM conversations WHERE id = ? AND user_id = ?', [convId, uid]);
        if (!owned) {
          res.status(404).json({ error: 'Conversation not found.' });
          return;
        }
      } else {
        convId = newId('conv');
        isNewConv = true;
      }

      let attachedDocName: string | undefined;
      let attachedDocText: string | undefined;
      if (documentId) {
        const docRow = (await dbQueryOne('SELECT original_name, doc_type, raw_extracted_text FROM documents WHERE id = ? AND user_id = ?', [String(documentId), uid])) as { original_name: string; doc_type: string; raw_extracted_text: string } | undefined;
        if (!docRow) {
          res.status(403).json({ error: 'Attached document does not belong to your account.' });
          return;
        }
        attachedDocName = `${docRow.original_name} (${docRow.doc_type})`;
        attachedDocText = docRow.raw_extracted_text;
      }

      const history = isNewConv
        ? []
        : ((await dbQuery('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC', [convId])) as Array<{ role: string; content: string }>);

      const structured = await runCitizenHelpDesk({
        message: cleanMessage,
        language: lang,
        jurisdiction: jurisdiction ? String(jurisdiction) : undefined,
        history,
        attachedDocName,
        attachedDocText,
      });

      const now = new Date().toISOString();
      const assistantNow = new Date(Date.now() + 1).toISOString();
      if (isNewConv) {
        await dbRun(
          `INSERT INTO conversations (id, user_id, case_id, title, language, category, jurisdiction, is_demo, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
          [
            convId,
            uid,
            cleanMessage.slice(0, 64),
            lang,
            structured.category || 'General',
            String(jurisdiction || 'Not specified'),
            req.user!.is_demo ? 1 : 0,
            now,
            assistantNow,
          ]
        );
      } else {
        await dbRun(
          'UPDATE conversations SET category = ?, jurisdiction = ?, updated_at = ? WHERE id = ?',
          [structured.category || 'General', String(jurisdiction || 'Not specified'), assistantNow, convId]
        );
      }

      const userMsgId = newId('msg');
      await dbRun(
        'INSERT INTO messages (id, conversation_id, role, content, structured_json, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
        [userMsgId, convId, 'user', cleanMessage, now]
      );

      const assistantMsgId = newId('msg');
      const summaryText = `${structured.whatIUnderstood}\n\n${structured.whatItMayMean}`;
      await dbRun(
        'INSERT INTO messages (id, conversation_id, role, content, structured_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [assistantMsgId, convId, 'assistant', summaryText, JSON.stringify(structured), assistantNow]
      );

      res.json({
        conversationId: convId,
        userMessage: { id: userMsgId, conversationId: convId, role: 'user', content: cleanMessage, structured: null, createdAt: now },
        assistantMessage: { id: assistantMsgId, conversationId: convId, role: 'assistant', content: summaryText, structured, createdAt: assistantNow },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process your request right now.';
      res.status(500).json({ error: msg });
    }
  });

  // --- DOCUMENTS & DOCUMENT INTELLIGENCE ---
  app.get('/api/documents', authMiddleware, async (req: AuthRequest, res) => {
    const docs = await dbQuery<Record<string, unknown>>(
      'SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC',
      [req.user!.id]
    );

    const formatted = await Promise.all(
      docs.map(async (d) => {
        const integrityEvents = await dbQuery(
          `SELECT event_type, recorded_sha256, observed_sha256, result, created_at
           FROM document_integrity_events WHERE document_id = ? ORDER BY created_at DESC LIMIT 20`,
          [String(d.id)]
        );
        const fields = await dbQuery('SELECT * FROM document_fields WHERE document_id = ?', [String(d.id)]);
        return {
          id: d.id,
          userId: d.user_id,
          caseId: d.case_id,
          folder: d.folder,
          originalName: d.original_name,
          mimeType: d.mime_type,
          sizeBytes: d.size_bytes,
          sha256: String(d.sha256 || ''),
          integrityEvents,
          docType: d.doc_type,
          languageDetected: d.language_detected,
          rawExtractedText: d.raw_extracted_text,
          ocrConfidence: d.ocr_confidence,
          analysis: d.analysis_json ? (typeof d.analysis_json === 'string' ? JSON.parse(d.analysis_json) : d.analysis_json) : null,
          fields: fields.map((f: Record<string, unknown>) => ({
            id: f.id,
            documentId: f.document_id,
            fieldKey: f.field_key,
            fieldLabel: f.field_label,
            rawValue: f.raw_value,
            confirmedValue: f.confirmed_value,
            confidence: f.confidence,
            isUserConfirmed: Boolean(f.is_user_confirmed),
            pageNumber: f.page_number,
          })),
          isDemo: Boolean(d.is_demo),
          createdAt: d.created_at,
        };
      })
    );
    res.json({ documents: formatted });
  });

  function buildPendingAiFallback(params: {
    fileName: string;
    textContent?: string;
    aiErrorMsg: string;
    consentRequired?: boolean;
  }) {
    const cleanText = (params.textContent || '').trim();
    const ragQuery = `${params.fileName} ${cleanText.slice(0, 500)}`.trim();
    const ragMatches = ragQuery ? searchLegalCorpus({ query: ragQuery, limit: 4 }) : { chunks: [] };
    const matchedSources = ragMatches.chunks
      .filter((c) => c.score >= 3.0)
      .reduce<Array<Record<string, string>>>((acc, ch) => {
        if (!acc.some((x) => x.sourceId === ch.sourceId)) {
          acc.push({
            sourceId: ch.sourceId,
            title: ch.sourceTitle,
            sectionOrArticle: [ch.sectionRef, ch.articleRef].filter(Boolean).join(' / ') || 'Overview',
            officialUrl: ch.officialUrl,
            jurisdiction: ch.jurisdiction,
            reviewStatus: ch.reviewStatus,
          });
        }
        return acc;
      }, []);

    const hasUrdu = /[\u0600-\u06FF]/.test(cleanText);
    const hasLatin = /[A-Za-z]/.test(cleanText);
    const languageDetected = hasUrdu && hasLatin ? 'Mixed (Urdu & English)' : hasUrdu ? 'Urdu' : 'English';

    const pendingNoteEn = params.consentRequired
      ? `Your file "${params.fileName}" was stored in your private vault. No AI analysis was run and the file was not sent to Google Gemini.`
      : `Your file "${params.fileName}" was uploaded and stored safely, but automated AI OCR/legal analysis could not complete right now (${params.aiErrorMsg}). You can preview or download your document, link it to a case, or click "Run AI Analysis" to retry.`;
    const pendingNoteUr = params.consentRequired
      ? `آپ کی دستاویز "${params.fileName}" نجی والٹ میں محفوظ ہے۔ اے آئی تجزیہ نہیں چلایا گیا اور فائل Google Gemini کو نہیں بھیجی گئی۔`
      : `آپ کی دستاویز "${params.fileName}" محفوظ طریقے سے اپ لوڈ ہو گئی ہے، لیکن اس وقت اے آئی تجزیہ مکمل نہیں ہو سکا (${params.aiErrorMsg})۔ آپ دستاویز کا پیش نظارہ کر سکتے ہیں یا دوبارہ اے آئی تجزیہ چلا سکتے ہیں۔`;
    const pendingNoteRoman = params.consentRequired
      ? `Aapki file "${params.fileName}" private vault mein mehfooz hai. AI analysis nahi chalaya gaya aur file Google Gemini ko nahi bheji gayi.`
      : `Aapka document "${params.fileName}" mehfooz tareeqe se upload ho gaya hai, lekin is waqt AI analysis mukammal nahi ho saka (${params.aiErrorMsg}). Aap document dekh sakte hain ya dobara AI Analysis chala sakte hain.`;

    const baseExplanation = (msg: string) => ({
      whatIsThis: 'Uploaded document saved to your private vault (AI analysis pending).',
      whyReceived: msg,
      whatItMeans: params.consentRequired
        ? 'You can explicitly request AI extraction later. The document will be sent to Google Gemini only after you confirm.'
        : 'Click "Run AI Analysis" above once AI service quota is available to extract structured clauses, dates, and multilingual explanations.',
      responsibilities: [],
      importantDatesNote: 'No dates were AI-verified yet. Inspect the original document carefully for deadlines.',
      nextSteps: [
        'Inspect the original document or extracted text on the left.',
        'Click "Run AI Analysis" to retry full AI OCR and clause extraction.',
        'Link this document to a Case Workspace if you need to organize evidence immediately.',
      ],
      legalTerms: [],
      potentialRisks: ['AI analysis has not run yet; verify all dates and amounts directly from your original file.'],
      missingOrUnclear: [params.aiErrorMsg],
      sourceTextVsAiNote: 'File stored safely; AI analysis pending.',
    });

    return {
      docType: 'Uploaded Document (Pending AI)',
      languageDetected,
      ocrConfidence: cleanText ? 'medium' : 'low',
      rawExtractedText: cleanText,
      extractedFields: [],
      analysis: {
        aiPending: true,
        aiError: params.consentRequired
          ? 'AI was not run. You can choose Run AI Analysis and confirm sending this document to Google Gemini.'
          : params.aiErrorMsg,
        documentOverview: pendingNoteEn,
        whyReceived: 'AI analysis could not finish during upload.',
        identifiers: [],
        clauses: [],
        responsibilities: [],
        potentialRisks: ['Automated AI extraction is pending; review the original document directly.'],
        missingOrUnclear: [params.aiErrorMsg],
        recommendedNextSteps: [
          'Click "Run AI Analysis" to analyze this document with AI.',
          'Review any visible dates or reference numbers in the Original File tab.',
        ],
        suggestedTasks: [],
        detectedDates: [],
        relevantTopics: [],
        matchedSources,
        explanations: {
          en: baseExplanation(pendingNoteEn),
          ur: baseExplanation(pendingNoteUr),
          roman: baseExplanation(pendingNoteRoman),
        },
      },
    };
  }

  app.post('/api/documents/upload', authMiddleware, aiRateLimiter, upload.single('file'), async (req: AuthRequest, res) => {
    let targetPath: string | null = null;
    let documentPersisted = false;
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a document file (PDF, DOCX, JPG, PNG, WEBP, or TXT).' });
        return;
      }

      const folder = String(req.body?.folder || 'General').trim();
      const caseId = req.body?.caseId ? String(req.body.caseId) : null;
      if (caseId) {
        const ownedCase = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [caseId, req.user!.id]);
        if (!ownedCase) {
          res.status(403).json({ error: 'Target case does not belong to your account.' });
          return;
        }
      }

      const ext = path.extname(file.originalname).toLowerCase();
      const magicErr = verifyMagicBytes(ext, file.buffer);
      if (magicErr) {
        res.status(400).json({ error: magicErr });
        return;
      }

      const canonicalMime = EXT_TO_CANONICAL_MIME[ext] || file.mimetype;
      targetPath = safeUploadPath(file.originalname);
      fs.writeFileSync(targetPath, file.buffer);
      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

      let textContent: string | undefined;
      let base64Data: string | undefined;

      if (ext === '.txt') {
        textContent = decodeTextBuffer(file.buffer);
      } else if (ext === '.docx') {
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        textContent = result.value || '';
      } else {
        base64Data = file.buffer.toString('base64');
      }

      let aiResult: {
        docType: string;
        languageDetected: string;
        ocrConfidence: string;
        rawExtractedText: string;
        extractedFields: Array<Record<string, unknown>>;
        analysis: Record<string, unknown>;
      };
      let aiWarning: string | null = null;
      const aiSkipped = req.body?.consentToGemini !== 'true';

      if (aiSkipped) {
        aiResult = buildPendingAiFallback({
          fileName: file.originalname,
          textContent,
          aiErrorMsg: 'Explicit consent to send this document to Google Gemini was not provided.',
          consentRequired: true,
        });
      } else {
        try {
          aiResult = await analyzeUploadedDocument({
            fileName: file.originalname,
            mimeType: canonicalMime,
            textContent,
            base64Data,
          });
        } catch (aiErr) {
          aiWarning = aiErr instanceof Error ? aiErr.message : 'AI analysis is temporarily unavailable.';
          aiResult = buildPendingAiFallback({
            fileName: file.originalname,
            textContent,
            aiErrorMsg: aiWarning,
          });
        }
      }

      const docId = newId('doc');
      const now = new Date().toISOString();
      await dbRun(
        `INSERT INTO documents (
          id, user_id, case_id, folder, original_name, stored_path, mime_type, size_bytes,
          doc_type, language_detected, raw_extracted_text, ocr_confidence, analysis_json, is_demo, created_at, sha256
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          docId,
          req.user!.id,
          caseId,
          folder,
          file.originalname,
          targetPath,
          canonicalMime,
          file.size,
          aiResult.docType || 'Other',
          aiResult.languageDetected || 'Mixed',
          aiResult.rawExtractedText || textContent || '',
          aiResult.ocrConfidence || 'medium',
          JSON.stringify(aiResult.analysis),
          req.user!.is_demo,
          now,
          sha256,
        ]
      );
      documentPersisted = true;

      logDocumentIntegrityEvent({
        documentId: docId,
        actorUserId: req.user!.id,
        eventType: 'uploaded',
        recordedSha256: sha256,
        observedSha256: sha256,
        result: 'recorded',
      });

      const savedFields = await Promise.all(
        (aiResult.extractedFields || []).map(async (f: Record<string, unknown>) => {
          const fid = newId('fld');
          const conf = ['high', 'needs_confirmation', 'not_detected', 'unreadable'].includes(String(f.confidence))
            ? String(f.confidence)
            : 'needs_confirmation';
          await dbRun(
            `INSERT INTO document_fields (id, document_id, field_key, field_label, raw_value, confirmed_value, confidence, is_user_confirmed, page_number)
             VALUES (?, ?, ?, ?, ?, '', ?, 0, ?)`,
            [
              fid,
              docId,
              String(f.fieldKey || 'field'),
              String(f.fieldLabel || 'Field'),
              String(f.rawValue || ''),
              conf,
              Number(f.pageNumber || 1),
            ]
          );
          return {
            id: fid,
            documentId: docId,
            fieldKey: String(f.fieldKey || 'field'),
            fieldLabel: String(f.fieldLabel || 'Field'),
            rawValue: String(f.rawValue || ''),
            confirmedValue: '',
            confidence: conf,
            isUserConfirmed: false,
            pageNumber: Number(f.pageNumber || 1),
          };
        })
      );

      await dbRun('INSERT INTO document_access_logs (id, document_id, actor_user_id, action, created_at) VALUES (?, ?, ?, ?, ?)', [
        newId('dlog'),
        docId,
        req.user!.id,
        aiWarning ? 'uploaded_pending_ai' : 'uploaded_and_analyzed',
        now,
      ]);

      if (caseId) {
        await dbRun('INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
          newId('evt'),
          caseId,
          'document_uploaded',
          `Uploaded ${file.originalname}`,
          aiWarning ? 'Uploaded (AI analysis pending)' : `Classified as ${aiResult.docType}`,
          now.slice(0, 10),
          now,
        ]);
      }

      res.status(201).json({
        aiWarning,
        aiSkipped,
        document: {
          id: docId,
          userId: req.user!.id,
          caseId,
          folder,
          originalName: file.originalname,
          mimeType: canonicalMime,
          sizeBytes: file.size,
          sha256,
          integrityEvents: [{
            event_type: 'uploaded',
            recorded_sha256: sha256,
            observed_sha256: sha256,
            result: 'recorded',
            created_at: now,
          }],
          docType: aiResult.docType || 'Other',
          languageDetected: aiResult.languageDetected || 'Mixed',
          rawExtractedText: aiResult.rawExtractedText || textContent || '',
          ocrConfidence: aiResult.ocrConfidence || 'medium',
          analysis: aiResult.analysis,
          fields: savedFields,
          isDemo: Boolean(req.user!.is_demo),
          createdAt: now,
        },
      });
    } catch (err) {
      if (!documentPersisted && targetPath && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      const msg = err instanceof Error ? err.message : 'Document upload failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/documents/:id/analyze', authMiddleware, aiRateLimiter, async (req: AuthRequest, res) => {
    try {
      if (req.body?.consentToGemini !== true) {
        res.status(400).json({ error: 'Explicit consent is required before sending this document to Google Gemini.' });
        return;
      }
      const doc = (await dbQueryOne('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      const stored = String(doc.stored_path || '');
      const ext = path.extname(String(doc.original_name || '')).toLowerCase();
      let textContent: string | undefined;
      let base64Data: string | undefined;

      if (stored && stored.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(stored)) {
        const buf = fs.readFileSync(stored);
        if (ext === '.txt') {
          textContent = decodeTextBuffer(buf);
        } else if (ext === '.docx') {
          const result = await mammoth.extractRawText({ buffer: buf });
          textContent = result.value || '';
        } else {
          base64Data = buf.toString('base64');
        }
      } else {
        textContent = String(doc.raw_extracted_text || '');
      }

      const aiResult = await analyzeUploadedDocument({
        fileName: String(doc.original_name),
        mimeType: String(doc.mime_type || 'text/plain'),
        textContent,
        base64Data,
      });

      await dbRun(
        `UPDATE documents
         SET doc_type = ?, language_detected = ?, raw_extracted_text = ?, ocr_confidence = ?, analysis_json = ?
         WHERE id = ? AND user_id = ?`,
        [
          aiResult.docType || 'Other',
          aiResult.languageDetected || 'Mixed',
          aiResult.rawExtractedText || textContent || String(doc.raw_extracted_text || ''),
          aiResult.ocrConfidence || 'medium',
          JSON.stringify(aiResult.analysis),
          String(doc.id),
          req.user!.id,
        ]
      );

      await dbRun('DELETE FROM document_fields WHERE document_id = ?', [String(doc.id)]);
      const savedFields = await Promise.all(
        (aiResult.extractedFields || []).map(async (f: Record<string, unknown>) => {
          const fid = newId('fld');
          const conf = ['high', 'needs_confirmation', 'not_detected', 'unreadable'].includes(String(f.confidence))
            ? String(f.confidence)
            : 'needs_confirmation';
          await dbRun(
            `INSERT INTO document_fields (id, document_id, field_key, field_label, raw_value, confirmed_value, confidence, is_user_confirmed, page_number)
             VALUES (?, ?, ?, ?, ?, '', ?, 0, ?)`,
            [
              fid,
              String(doc.id),
              String(f.fieldKey || 'field'),
              String(f.fieldLabel || 'Field'),
              String(f.rawValue || ''),
              conf,
              Number(f.pageNumber || 1),
            ]
          );
          return {
            id: fid,
            documentId: String(doc.id),
            fieldKey: String(f.fieldKey || 'field'),
            fieldLabel: String(f.fieldLabel || 'Field'),
            rawValue: String(f.rawValue || ''),
            confirmedValue: '',
            confidence: conf,
            isUserConfirmed: false,
            pageNumber: Number(f.pageNumber || 1),
          };
        })
      );

      await dbRun('INSERT INTO document_access_logs (id, document_id, actor_user_id, action, created_at) VALUES (?, ?, ?, ?, ?)', [
        newId('dlog'),
        String(doc.id),
        req.user!.id,
        'reanalyzed_by_ai',
        new Date().toISOString(),
      ]);

      res.json({
        document: {
          id: String(doc.id),
          userId: String(doc.user_id),
          caseId: doc.case_id ? String(doc.case_id) : null,
          folder: String(doc.folder),
          originalName: String(doc.original_name),
          mimeType: String(doc.mime_type),
          sizeBytes: Number(doc.size_bytes),
          sha256: String(doc.sha256 || ''),
          docType: aiResult.docType || 'Other',
          languageDetected: aiResult.languageDetected || 'Mixed',
          rawExtractedText: aiResult.rawExtractedText || textContent || String(doc.raw_extracted_text || ''),
          ocrConfidence: aiResult.ocrConfidence || 'medium',
          analysis: aiResult.analysis,
          fields: savedFields,
          isDemo: Boolean(doc.is_demo),
          createdAt: String(doc.created_at),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document AI analysis failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/documents/:docId/fields/:fieldId', authMiddleware, async (req: AuthRequest, res) => {
    const { confirmedValue } = req.body ?? {};
    const doc = await dbQueryOne('SELECT id FROM documents WHERE id = ? AND user_id = ?', [req.params.docId, req.user!.id]);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    await dbRun(
      'UPDATE document_fields SET confirmed_value = ?, is_user_confirmed = 1 WHERE id = ? AND document_id = ?',
      [String(confirmedValue ?? ''), req.params.fieldId, req.params.docId]
    );
    res.json({ ok: true });
  });

  app.get('/api/documents/:id/preview', authMiddleware, async (req: AuthRequest, res) => {
    const doc = (await dbQueryOne('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const stored = String(doc.stored_path || '');
    if (stored && stored.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(stored)) {
      res.setHeader('Content-Type', String(doc.mime_type || 'application/octet-stream'));
      res.setHeader('Content-Disposition', 'inline');
      res.sendFile(stored);
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(String(doc.raw_extracted_text || ''));
  });

  app.get('/api/documents/:id/download', authMiddleware, async (req: AuthRequest, res) => {
    const doc = (await dbQueryOne('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    await dbRun('INSERT INTO document_access_logs (id, document_id, actor_user_id, action, created_at) VALUES (?, ?, ?, ?, ?)', [
      newId('dlog'),
      String(doc.id),
      req.user!.id,
      'downloaded',
      new Date().toISOString(),
    ]);
    logDocumentIntegrityEvent({
      documentId: String(doc.id),
      actorUserId: req.user!.id,
      eventType: 'downloaded',
      recordedSha256: String(doc.sha256 || ''),
      result: 'downloaded',
    });

    const stored = String(doc.stored_path || '');
    if (stored && stored.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(stored)) {
      res.download(stored, String(doc.original_name));
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${String(doc.original_name).replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
    res.send(String(doc.raw_extracted_text || ''));
  });

  app.post('/api/documents/:id/verify-integrity', authMiddleware, async (req: AuthRequest, res) => {
    const doc = (await dbQueryOne('SELECT id, stored_path, sha256 FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as
      | { id: string; stored_path: string; sha256: string }
      | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const recordedSha256 = String(doc.sha256 || '');
    const storedPath = String(doc.stored_path || '');
    if (!/^[a-f0-9]{64}$/i.test(recordedSha256) || !storedPath.startsWith(UPLOAD_ROOT + path.sep)) {
      res.json({ status: 'unavailable', message: 'No upload hash is recorded for this document.' });
      return;
    }

    if (!fs.existsSync(storedPath)) {
      logDocumentIntegrityEvent({
        documentId: String(doc.id),
        actorUserId: req.user!.id,
        eventType: 'integrity_checked',
        recordedSha256,
        result: 'file_missing',
      });
      res.json({ status: 'unavailable', message: 'The stored original file is not available.' });
      return;
    }

    const observedSha256 = crypto.createHash('sha256').update(fs.readFileSync(storedPath)).digest('hex');
    const matches = crypto.timingSafeEqual(
      Buffer.from(recordedSha256.toLowerCase(), 'hex'),
      Buffer.from(observedSha256, 'hex')
    );
    const status = matches ? 'match' : 'mismatch';
    logDocumentIntegrityEvent({
      documentId: String(doc.id),
      actorUserId: req.user!.id,
      eventType: 'integrity_checked',
      recordedSha256,
      observedSha256,
      result: status,
    });
    logAudit(req.user!.id, req.user!.role, 'document_integrity_verified', 'document', String(doc.id), status);
    res.json({
      status,
      message: matches ? 'Hash matches recorded upload.' : 'Hash mismatch.',
      recordedSha256,
      observedSha256,
    });
  });

  app.delete('/api/documents/:id', authMiddleware, async (req: AuthRequest, res) => {
    const doc = (await dbQueryOne('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const stored = String(doc.stored_path || '');
    if (stored && stored.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(stored)) {
      fs.unlinkSync(stored);
    }
    logAudit(
      req.user!.id,
      req.user!.role,
      'document_deleted',
      'document',
      String(doc.id),
      'User-requested document deletion; per-document integrity events are removed with the document.'
    );
    await dbRun('DELETE FROM documents WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  });

  // --- VERIFIED LEGAL RESEARCH ---
  app.get('/api/research/sources', authMiddleware, async (_req, res) => {
    try {
      const rows = (await dbQuery('SELECT * FROM legal_sources WHERE active = 1 ORDER BY jurisdiction ASC, title ASC')) as Array<Record<string, unknown>>;
      if (rows && rows.length > 0) {
        res.json({
          sources: rows.map((r) => ({
            id: r.id,
            title: r.title,
            issuingAuthority: r.issuing_authority,
            officialUrl: r.official_url,
            jurisdiction: r.jurisdiction,
            province: r.province || '',
            sourceType: r.source_type,
            topic: r.topic,
            category: r.category || '',
            publicationDate: r.publication_date,
            effectiveDate: r.effective_date,
            amendmentStatus: r.amendment_status,
            lastCheckedDate: r.last_checked_date,
            reviewStatus: r.review_status,
            summary: r.summary,
            keyProvisions: r.key_provisions,
            sourceProvenance: r.source_provenance || '',
            version: r.version,
            active: Boolean(r.active),
          })),
        });
        return;
      }
    } catch (err) {
      console.warn('[Research Sources Error]', err);
    }

    // Direct fallback from PAKISTAN_LEGAL_CORPUS so 0 Qawaneen is never shown
    res.json({
      sources: PAKISTAN_LEGAL_CORPUS.map((c) => ({
        id: c.id,
        title: c.title,
        issuingAuthority: c.issuingAuthority,
        officialUrl: c.officialUrl,
        jurisdiction: c.jurisdiction,
        province: c.province || '',
        sourceType: c.sourceType,
        topic: c.topic,
        category: c.category || '',
        publicationDate: c.publicationDate,
        effectiveDate: c.effectiveDate,
        amendmentStatus: c.amendmentStatus,
        lastCheckedDate: c.lastCheckedDate,
        reviewStatus: c.reviewStatus,
        summary: c.summary,
        keyProvisions: c.keyProvisions,
        sourceProvenance: c.sourceProvenance || '',
        version: c.version,
        active: true,
      })),
    });
  });

  app.get('/api/research/search', authMiddleware, (req, res) => {
    const q = String(req.query.q || '').trim();
    const jurisdiction = req.query.jurisdiction ? String(req.query.jurisdiction) : undefined;
    const topic = req.query.topic ? String(req.query.topic) : undefined;
    const category = req.query.category ? String(req.query.category) : undefined;
    const section = req.query.section ? String(req.query.section) : undefined;
    const law = req.query.law ? String(req.query.law) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const results = searchLegalCorpus({
      query: q,
      jurisdiction,
      topic,
      category,
      sectionQuery: section,
      lawQuery: law,
      statusFilter: status,
      limit: 12,
    });
    res.json(results);
  });

  app.post('/api/research/query', authMiddleware, aiRateLimiter, async (req: AuthRequest, res) => {
    try {
      const { question, jurisdiction, language, includeOfficialWebSearch } = req.body ?? {};
      if (!question || !jurisdiction) {
        res.status(400).json({ error: 'Both a legal question and a jurisdiction are required.' });
        return;
      }
      const result = await runVerifiedLegalResearch({
        question: String(question).trim(),
        jurisdiction: String(jurisdiction),
        language: language === 'ur' || language === 'roman' ? language : 'en',
        includeOfficialWebSearch: Boolean(includeOfficialWebSearch),
      });
      res.json({ result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Legal research request failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/research/saved', authMiddleware, (req: AuthRequest, res) => {
    const rows = db
      .prepare(
        `SELECT sr.*, c.title as case_title FROM saved_research sr
         LEFT JOIN cases c ON c.id = sr.case_id
         WHERE sr.user_id = ? ORDER BY sr.created_at DESC`
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;
    res.json({
      saved: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        caseId: r.case_id,
        caseTitle: r.case_title || null,
        question: r.question,
        jurisdiction: r.jurisdiction,
        answer: JSON.parse(String(r.answer_json)),
        citations: JSON.parse(String(r.citations_json || '[]')),
        isDemo: Boolean(r.is_demo),
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/research/saved', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { question, jurisdiction, answer, citations, caseId } = req.body ?? {};
      if (!question || !answer) {
        res.status(400).json({ error: 'Question and research answer are required to save a report.' });
        return;
      }
      if (caseId) {
        const owned = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [String(caseId), req.user!.id]);
        if (!owned) {
          res.status(403).json({ error: 'Target case does not belong to your account.' });
          return;
        }
      }
      const id = newId('res');
      const now = new Date().toISOString();
      await dbRun(
        `INSERT INTO saved_research (id, user_id, case_id, question, jurisdiction, answer_json, citations_json, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          req.user!.id,
          caseId || null,
          String(question).trim(),
          String(jurisdiction || 'Pakistan'),
          JSON.stringify(answer),
          JSON.stringify(Array.isArray(citations) ? citations : []),
          req.user!.is_demo ? 1 : 0,
          now,
        ]
      );
      if (caseId) {
        await dbRun(
          'INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            newId('evt'),
            String(caseId),
            'research_saved',
            `Saved Research: ${String(question).slice(0, 60)}`,
            `Jurisdiction: ${String(jurisdiction || 'Pakistan')}`,
            now.slice(0, 10),
            now,
          ]
        );
      }
      res.status(201).json({ id });
    } catch (err) {
      console.error('[Save Research Error]', err);
      res.status(500).json({ error: 'Unable to save research.' });
    }
  });

  app.delete('/api/research/saved/:id', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const existing = await dbQueryOne('SELECT id FROM saved_research WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
      if (!existing) {
        res.status(404).json({ error: 'Saved research report not found.' });
        return;
      }
      await dbRun('DELETE FROM saved_research WHERE id = ?', [req.params.id]);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Delete Research Error]', err);
      res.status(500).json({ error: 'Unable to delete research.' });
    }
  });

  app.post('/api/research/report', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { module, referenceId, reason } = req.body ?? {};
      if (!reason || !String(reason).trim()) {
        res.status(400).json({ error: 'Please describe the issue or inaccuracy.' });
        return;
      }
      await dbRun(
        'INSERT INTO reported_content (id, user_id, module, reference_id, reason, status, admin_notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          newId('rep'),
          req.user!.id,
          String(module || 'legal_research'),
          String(referenceId || 'general'),
          String(reason).trim(),
          'open',
          '',
          new Date().toISOString(),
        ]
      );
      res.status(201).json({ ok: true });
    } catch (err) {
      console.error('[Report Content Error]', err);
      res.status(500).json({ error: 'Unable to report content.' });
    }
  });

  // --- GOVERNMENT SERVICES NAVIGATOR ---
  app.get('/api/services', authMiddleware, async (req: AuthRequest, res) => {
    try {
      let rows = (await dbQuery('SELECT * FROM government_services WHERE active = 1 OR active IS NULL ORDER BY category ASC, title ASC')) as Array<Record<string, unknown>>;

      if (!rows || rows.length === 0) {
        console.warn('[Services] government_services is empty, seeding knowledge base...');
        await seedKnowledgeBase();
        rows = (await dbQuery('SELECT * FROM government_services WHERE active = 1 OR active IS NULL ORDER BY category ASC, title ASC')) as Array<Record<string, unknown>>;
      }

      // If still empty (e.g. database without seed access), fall back to GOVERNMENT_SERVICES_SEED directly
      if (!rows || rows.length === 0) {
        rows = GOVERNMENT_SERVICES_SEED.map((s) => ({
          id: s.id,
          title: s.title,
          title_ur: s.titleUr,
          category: s.category,
          jurisdiction: s.jurisdiction,
          district: s.district,
          authority: s.authority,
          official_url: s.officialUrl,
          contact_info: s.contactInfo || '',
          eligibility: s.eligibility,
          requirements_json: JSON.stringify(s.requirements),
          steps_json: JSON.stringify(s.steps),
          fees: s.fees,
          timeline: s.timeline,
          last_checked_date: s.lastCheckedDate,
          source_status: s.sourceStatus,
          active: 1,
        }));
      }

      const checklists = (await dbQuery(
        'SELECT service_id, checked_items_json, notes FROM service_checklists WHERE user_id = ?',
        [req.user!.id]
      )) as Array<{ service_id: string; checked_items_json: string; notes: string }>;
      const checklistMap = new Map((checklists || []).map((c) => [String(c.service_id), c]));

      res.json({
        services: rows.map((r) => {
          const saved = checklistMap.get(String(r.id));
          let requirements: string[] = [];
          try {
            requirements = typeof r.requirements_json === 'string'
              ? JSON.parse(r.requirements_json || '[]')
              : (r.requirements_json as string[] || []);
          } catch {
            requirements = [];
          }

          let steps: string[] = [];
          try {
            steps = typeof r.steps_json === 'string'
              ? JSON.parse(r.steps_json || '[]')
              : (r.steps_json as string[] || []);
          } catch {
            steps = [];
          }

          let savedChecklist: string[] = [];
          try {
            savedChecklist = saved
              ? (typeof saved.checked_items_json === 'string'
                  ? JSON.parse(saved.checked_items_json || '[]')
                  : (saved.checked_items_json as string[] || []))
              : [];
          } catch {
            savedChecklist = [];
          }

          return {
            id: r.id,
            title: r.title,
            titleUr: r.title_ur,
            category: r.category,
            jurisdiction: r.jurisdiction,
            district: r.district,
            authority: r.authority,
            officialUrl: r.official_url,
            contactInfo: r.contact_info || '',
            eligibility: r.eligibility,
            requirements,
            steps,
            fees: r.fees,
            timeline: r.timeline,
            lastCheckedDate: r.last_checked_date,
            sourceStatus: r.source_status,
            active: Boolean(r.active),
            savedChecklist,
            savedNotes: saved ? saved.notes : '',
          };
        }),
      });
    } catch (err) {
      console.error('[Services Error]', err);
      // Fallback response with seed data so frontend is NEVER blank
      res.json({
        services: GOVERNMENT_SERVICES_SEED.map((s) => ({
          id: s.id,
          title: s.title,
          titleUr: s.titleUr,
          category: s.category,
          jurisdiction: s.jurisdiction,
          district: s.district,
          authority: s.authority,
          officialUrl: s.officialUrl,
          contactInfo: s.contactInfo || '',
          eligibility: s.eligibility,
          requirements: s.requirements,
          steps: s.steps,
          fees: s.fees,
          timeline: s.timeline,
          lastCheckedDate: s.lastCheckedDate,
          sourceStatus: s.sourceStatus,
          active: true,
          savedChecklist: [],
          savedNotes: '',
        })),
      });
    }
  });

  app.put('/api/services/:id/checklist', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { checkedItems, notes } = req.body ?? {};
      const now = new Date().toISOString();
      const existing = await dbQueryOne(
        'SELECT id FROM service_checklists WHERE user_id = ? AND service_id = ?',
        [req.user!.id, req.params.id]
      );
      if (existing) {
        await dbRun(
          'UPDATE service_checklists SET checked_items_json = ?, notes = ?, updated_at = ? WHERE user_id = ? AND service_id = ?',
          [
            JSON.stringify(Array.isArray(checkedItems) ? checkedItems : []),
            String(notes || ''),
            now,
            req.user!.id,
            req.params.id,
          ]
        );
      } else {
        await dbRun(
          'INSERT INTO service_checklists (id, user_id, service_id, checked_items_json, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          [
            newId('chk'),
            req.user!.id,
            req.params.id,
            JSON.stringify(Array.isArray(checkedItems) ? checkedItems : []),
            String(notes || ''),
            now,
          ]
        );
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('[Checklist Update Error]', err);
      res.status(500).json({ error: 'Unable to update service checklist.' });
    }
  });

  // --- MY CASES ---
  app.get('/api/cases', authMiddleware, async (req: AuthRequest, res) => {
    const rows = (await dbQuery('SELECT * FROM cases WHERE user_id = ? ORDER BY updated_at DESC', [req.user!.id])) as Array<Record<string, unknown>>;
    res.json({
      cases: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        title: r.title,
        category: r.category,
        description: r.description,
        jurisdiction: r.jurisdiction,
        location: r.location,
        parties: typeof r.parties_json === 'string' ? JSON.parse(r.parties_json || '[]') : (r.parties_json || []),
        status: r.status,
        aiSummary: r.ai_summary,
        userConfirmedSummary: r.user_confirmed_summary,
        isDemo: Boolean(r.is_demo),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/cases', authMiddleware, async (req: AuthRequest, res) => {
    const { title, category, description, jurisdiction, location, parties, aiSummary } = req.body ?? {};
    if (!title || !description) {
      res.status(400).json({ error: 'Case title and description are required.' });
      return;
    }
    const id = newId('case');
    const now = new Date().toISOString();
    await dbRun(
      `INSERT INTO cases (
        id, user_id, title, category, description, jurisdiction, location, parties_json,
        status, ai_summary, user_confirmed_summary, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'New', ?, '', ?, ?, ?)`,
      [
        id,
        req.user!.id,
        String(title).trim(),
        String(category || 'Citizen matter'),
        String(description).trim(),
        String(jurisdiction || req.user!.province),
        String(location || req.user!.city),
        JSON.stringify(Array.isArray(parties) ? parties : []),
        String(aiSummary || ''),
        req.user!.is_demo,
        now,
        now,
      ]
    );

    await dbRun(
      'INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        newId('evt'),
        id,
        'case_created',
        'Matter Workspace Created',
        String(description).trim().slice(0, 140),
        now.slice(0, 10),
        now,
      ]
    );

    res.status(201).json({ id });
  });

  app.get('/api/cases/:id', authMiddleware, async (req: AuthRequest, res) => {
    const c = (await dbQueryOne('SELECT * FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const events = await dbQuery(
      `SELECT e.*, d.original_name as document_name FROM case_events e
       LEFT JOIN documents d ON d.id = e.document_id
       WHERE e.case_id = ? ORDER BY e.event_date DESC, e.created_at DESC`,
      [req.params.id]
    );
    const tasks = await dbQuery('SELECT * FROM case_tasks WHERE case_id = ? ORDER BY status ASC, due_date ASC', [req.params.id]);
    const documents = await dbQuery('SELECT id, original_name, doc_type, ocr_confidence, created_at FROM documents WHERE case_id = ?', [req.params.id]);
    const drafts = await dbQuery('SELECT id, title, draft_type, status, updated_at FROM drafts WHERE case_id = ?', [req.params.id]);
    const consultations = await dbQuery(
      `SELECT cr.*, lp.full_name as lawyer_name, lp.verification_status as lawyer_verification_status
       FROM consultation_requests cr
       JOIN lawyer_profiles lp ON lp.id = cr.lawyer_profile_id
       WHERE cr.case_id = ?`,
      [req.params.id]
    );
    const savedResearch = (await dbQuery(
      'SELECT id, question, jurisdiction, answer_json, citations_json, created_at FROM saved_research WHERE case_id = ? AND user_id = ? ORDER BY created_at DESC',
      [req.params.id, req.user!.id]
    )) as Array<Record<string, unknown>>;

    res.json({
      caseItem: {
        id: c.id,
        userId: c.user_id,
        title: c.title,
        category: c.category,
        description: c.description,
        jurisdiction: c.jurisdiction,
        location: c.location,
        parties: typeof c.parties_json === 'string' ? JSON.parse(c.parties_json || '[]') : (c.parties_json || []),
        status: c.status,
        aiSummary: c.ai_summary,
        userConfirmedSummary: c.user_confirmed_summary,
        isDemo: Boolean(c.is_demo),
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      },
      events,
      tasks,
      documents,
      drafts,
      consultations,
      savedResearch: savedResearch.map((sr) => ({
        id: sr.id,
        question: sr.question,
        jurisdiction: sr.jurisdiction,
        answer: typeof sr.answer_json === 'string' ? JSON.parse(sr.answer_json) : sr.answer_json,
        citations: typeof sr.citations_json === 'string' ? JSON.parse(sr.citations_json || '[]') : (sr.citations_json || []),
        createdAt: sr.created_at,
      })),
    });
  });

  app.patch('/api/cases/:id', authMiddleware, async (req: AuthRequest, res) => {
    const c = (await dbQueryOne('SELECT * FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const { status, userConfirmedSummary, description } = req.body ?? {};
    const now = new Date().toISOString();
    await dbRun('UPDATE cases SET status = ?, user_confirmed_summary = ?, description = ?, updated_at = ? WHERE id = ?', [
      status ? String(status) : String(c.status),
      userConfirmedSummary !== undefined ? String(userConfirmedSummary) : String(c.user_confirmed_summary),
      description !== undefined ? String(description) : String(c.description),
      now,
      req.params.id,
    ]);
    if (status && status !== c.status) {
      await dbRun('INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
        newId('evt'),
        req.params.id,
        'status_updated',
        `Status changed to ${status}`,
        '',
        now.slice(0, 10),
        now,
      ]);
    }
    res.json({ ok: true });
  });

  app.delete('/api/cases/:id', authMiddleware, async (req: AuthRequest, res) => {
    const c = (await dbQueryOne('SELECT id, title FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as { id: string; title: string } | undefined;
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    await dbRun('DELETE FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
    logAudit(req.user!.id, req.user!.role, 'case_deleted', 'case', req.params.id, c.title);
    res.json({ ok: true });
  });

  app.post('/api/cases/:id/events', authMiddleware, async (req: AuthRequest, res) => {
    const c = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const { title, details, eventDate, eventType, documentId, evidenceRef } = req.body ?? {};
    let validDocId: string | null = null;
    if (documentId) {
      const ownedDoc = await dbQueryOne('SELECT id FROM documents WHERE id = ? AND user_id = ?', [String(documentId), req.user!.id]);
      if (!ownedDoc) {
        res.status(403).json({ error: 'Referenced document does not belong to your account.' });
        return;
      }
      validDocId = String(documentId);
    }
    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO case_events (id, case_id, event_type, title, details, event_date, document_id, evidence_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        newId('evt'),
        req.params.id,
        String(eventType || 'evidence_note'),
        String(title || 'Evidence / Timeline entry'),
        String(details || ''),
        String(eventDate || now.slice(0, 10)),
        validDocId,
        String(evidenceRef || ''),
        now,
      ]
    );
    res.status(201).json({ ok: true });
  });

  app.post('/api/cases/:id/link-document', authMiddleware, async (req: AuthRequest, res) => {
    const c = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const { documentId } = req.body ?? {};
    const d = (await dbQueryOne('SELECT id, original_name FROM documents WHERE id = ? AND user_id = ?', [String(documentId || ''), req.user!.id])) as { id: string; original_name: string } | undefined;
    if (!d) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const now = new Date().toISOString();
    await dbRun('UPDATE documents SET case_id = ? WHERE id = ?', [req.params.id, d.id]);
    logDocumentIntegrityEvent({
      documentId: d.id,
      actorUserId: req.user!.id,
      eventType: 'linked_to_case',
      result: 'linked',
    });
    await dbRun('INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      newId('evt'),
      req.params.id,
      'document_linked',
      `Linked ${d.original_name}`,
      'Attached document from private library.',
      now.slice(0, 10),
      now,
    ]);
    res.json({ ok: true });
  });

  app.post('/api/cases/:id/tasks', authMiddleware, async (req: AuthRequest, res) => {
    const c = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
    if (!c) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const { title, dueDate, priority } = req.body ?? {};
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const id = newId('tsk');
    await dbRun(
      'INSERT INTO case_tasks (id, case_id, user_id, title, due_date, priority, status, source_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, req.params.id, req.user!.id, String(title).trim(), dueDate || null, priority || 'medium', 'pending', 'manual', new Date().toISOString()]
    );
    res.status(201).json({ id });
  });

  app.patch('/api/tasks/:taskId', authMiddleware, async (req: AuthRequest, res) => {
    const { status } = req.body ?? {};
    const t = await dbQueryOne('SELECT id FROM case_tasks WHERE id = ? AND user_id = ?', [req.params.taskId, req.user!.id]);
    if (!t) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    await dbRun('UPDATE case_tasks SET status = ? WHERE id = ?', [status === 'completed' ? 'completed' : 'pending', req.params.taskId]);
    res.json({ ok: true });
  });

  // --- DRAFTS ---
  app.get('/api/drafts', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const rows = (await dbQuery('SELECT * FROM drafts WHERE user_id = ? ORDER BY updated_at DESC', [req.user!.id])) as Array<Record<string, unknown>>;
      res.json({
        drafts: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          caseId: r.case_id,
          title: r.title,
          draftType: r.draft_type,
          language: r.language,
          content: r.content,
          uncertainHighlights: typeof r.uncertain_highlights_json === 'string' ? JSON.parse(r.uncertain_highlights_json || '[]') : (r.uncertain_highlights_json || []),
          reviewChecklist: typeof r.review_checklist_json === 'string' ? JSON.parse(r.review_checklist_json || '[]') : (r.review_checklist_json || []),
          status: r.status,
          isDemo: Boolean(r.is_demo),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
    } catch (err) {
      console.error('[Get Drafts Error]', err);
      res.status(500).json({ error: 'Unable to fetch drafts.' });
    }
  });

  app.post('/api/drafts/generate', authMiddleware, aiRateLimiter, async (req: AuthRequest, res) => {
    try {
      const { draftType, language, facts, caseId, jurisdiction } = req.body ?? {};
      if (!draftType || !facts) {
        res.status(400).json({ error: 'Draft type and facts are required.' });
        return;
      }
      let caseTitle: string | undefined;
      if (caseId) {
        const c = (await dbQueryOne('SELECT title FROM cases WHERE id = ? AND user_id = ?', [String(caseId), req.user!.id])) as { title: string } | undefined;
        if (!c) {
          res.status(403).json({ error: 'Selected case does not belong to your account.' });
          return;
        }
        caseTitle = c.title;
      }

      const lang: 'en' | 'ur' | 'roman' = language === 'ur' || language === 'roman' ? language : 'en';
      const generated = await generatePreliminaryDraft({
        draftType: String(draftType),
        language: lang,
        facts: String(facts),
        caseTitle,
        jurisdiction: jurisdiction ? String(jurisdiction) : req.user!.province,
      });

      const id = newId('drf');
      const now = new Date().toISOString();
      await dbRun(
        `INSERT INTO drafts (
          id, user_id, case_id, title, draft_type, language, content,
          uncertain_highlights_json, review_checklist_json, status, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
        [
          id,
          req.user!.id,
          caseId || null,
          generated.title,
          String(draftType),
          lang,
          generated.content,
          JSON.stringify(generated.uncertainHighlights || []),
          JSON.stringify(generated.reviewChecklist || []),
          req.user!.is_demo ? 1 : 0,
          now,
          now,
        ]
      );

      await dbRun(
        'INSERT INTO draft_versions (id, draft_id, version_num, content, created_at) VALUES (?, ?, 1, ?, ?)',
        [newId('drv'), id, generated.content, now]
      );

      res.status(201).json({
        draft: {
          id,
          userId: req.user!.id,
          caseId: caseId || null,
          title: generated.title,
          draftType: String(draftType),
          language: lang,
          content: generated.content,
          uncertainHighlights: generated.uncertainHighlights || [],
          reviewChecklist: generated.reviewChecklist || [],
          status: 'draft',
          isDemo: Boolean(req.user!.is_demo),
          createdAt: now,
          updatedAt: now,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Draft generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/drafts/:id', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const d = (await dbQueryOne('SELECT * FROM drafts WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id])) as Record<string, unknown> | undefined;
      if (!d) {
        res.status(404).json({ error: 'Draft not found.' });
        return;
      }
      const { title, content, status } = req.body ?? {};
      const now = new Date().toISOString();
      const nextTitle = title ? String(title).trim() : String(d.title);
      const nextContent = content !== undefined ? String(content) : String(d.content);
      const nextStatus = status && ['draft', 'ready_for_review', 'lawyer_reviewed'].includes(String(status)) ? String(status) : String(d.status);
      await dbRun(
        'UPDATE drafts SET title = ?, content = ?, status = ?, updated_at = ? WHERE id = ?',
        [nextTitle, nextContent, nextStatus, now, req.params.id]
      );
      const maxV = (await dbQueryOne('SELECT MAX(version_num) as mv FROM draft_versions WHERE draft_id = ?', [req.params.id])) as { mv: number | null } | undefined;
      await dbRun(
        'INSERT INTO draft_versions (id, draft_id, version_num, content, created_at) VALUES (?, ?, ?, ?, ?)',
        [newId('drv'), req.params.id, Number(maxV?.mv || 0) + 1, nextContent, now]
      );
      res.json({
        ok: true,
        draft: {
          id: req.params.id,
          title: nextTitle,
          content: nextContent,
          status: nextStatus,
          updatedAt: now,
        },
      });
    } catch (err) {
      console.error('[Update Draft Error]', err);
      res.status(500).json({ error: 'Unable to update draft.' });
    }
  });

  app.delete('/api/drafts/:id', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const d = await dbQueryOne('SELECT id FROM drafts WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
      if (!d) {
        res.status(404).json({ error: 'Draft not found.' });
        return;
      }
      await dbRun('DELETE FROM drafts WHERE id = ?', [req.params.id]);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Delete Draft Error]', err);
      res.status(500).json({ error: 'Unable to delete draft.' });
    }
  });

  app.get('/api/drafts/:id/versions', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const d = await dbQueryOne('SELECT id FROM drafts WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
      if (!d) {
        res.status(404).json({ error: 'Draft not found.' });
        return;
      }
      const versions = (await dbQuery('SELECT * FROM draft_versions WHERE draft_id = ? ORDER BY version_num DESC', [req.params.id])) as Array<Record<string, unknown>>;
      res.json({
        versions: versions.map((v) => ({
          id: v.id,
          draftId: v.draft_id,
          versionNum: v.version_num,
          content: v.content,
          createdAt: v.created_at,
        })),
      });
    } catch (err) {
      console.error('[Draft Versions Error]', err);
      res.status(500).json({ error: 'Unable to fetch draft versions.' });
    }
  });

  // --- REMINDERS ---
  app.get('/api/reminders', authMiddleware, async (req: AuthRequest, res) => {
    const rows = (await dbQuery('SELECT * FROM reminders WHERE user_id = ? ORDER BY due_date ASC', [req.user!.id])) as Array<Record<string, unknown>>;
    res.json({
      reminders: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        caseId: r.case_id,
        documentId: r.document_id,
        title: r.title,
        dueDate: r.due_date,
        dateType: r.date_type,
        sourceLabel: r.source_label,
        sourcePage: r.source_page,
        confidence: r.confidence,
        userConfirmed: Boolean(r.user_confirmed),
        legallyVerified: Boolean(r.legally_verified),
        status: r.status,
        isDemo: Boolean(r.is_demo),
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/reminders', authMiddleware, async (req: AuthRequest, res) => {
    const { title, dueDate, dateType, caseId, documentId, sourceLabel, sourcePage, confidence, userConfirmed } = req.body ?? {};
    if (!title || !dueDate) {
      res.status(400).json({ error: 'Title and due date are required.' });
      return;
    }
    if (!userConfirmed) {
      res.status(400).json({ error: 'Dates must be explicitly confirmed by the user before scheduling a reminder.' });
      return;
    }
    if (caseId && !(await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [String(caseId), req.user!.id]))) {
      res.status(403).json({ error: 'Selected case does not belong to your account.' });
      return;
    }
    if (documentId && !(await dbQueryOne('SELECT id FROM documents WHERE id = ? AND user_id = ?', [String(documentId), req.user!.id]))) {
      res.status(403).json({ error: 'Selected document does not belong to your account.' });
      return;
    }
    const id = newId('rem');
    await dbRun(
      `INSERT INTO reminders (
        id, user_id, case_id, document_id, title, due_date, date_type, source_label,
        source_page, confidence, user_confirmed, legally_verified, status, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'upcoming', ?, ?)`,
      [
        id,
        req.user!.id,
        caseId || null,
        documentId || null,
        String(title).trim(),
        String(dueDate),
        String(dateType || 'User-created reminder'),
        String(sourceLabel || 'User confirmed'),
        sourcePage || null,
        String(confidence || 'high'),
        req.user!.is_demo,
        new Date().toISOString(),
      ]
    );
    res.status(201).json({ id });
  });

  app.patch('/api/reminders/:id', authMiddleware, async (req: AuthRequest, res) => {
    const r = await dbQueryOne('SELECT id FROM reminders WHERE id = ? AND user_id = ?', [req.params.id, req.user!.id]);
    if (!r) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    const { dueDate, userConfirmed, status, title } = req.body ?? {};
    const current = (await dbQueryOne('SELECT * FROM reminders WHERE id = ?', [req.params.id])) as Record<string, unknown>;
    await dbRun('UPDATE reminders SET title = ?, due_date = ?, user_confirmed = ?, status = ? WHERE id = ?', [
      title !== undefined ? String(title) : String(current.title),
      dueDate !== undefined ? String(dueDate) : String(current.due_date),
      userConfirmed !== undefined ? (userConfirmed ? 1 : 0) : Number(current.user_confirmed),
      status !== undefined ? String(status) : String(current.status),
      req.params.id,
    ]);
    res.json({ ok: true });
  });

  // --- LAWYERS & CONSULTATIONS ---
  app.get('/api/lawyers', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const rows = (await dbQuery(
        'SELECT * FROM lawyer_profiles ORDER BY verification_status ASC, full_name ASC'
      )) as Array<Record<string, unknown>>;
      res.json({
        lawyers: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          fullName: r.full_name,
          barCouncilNo: r.bar_council_no,
          province: r.province,
          city: r.city,
          practiceAreas: typeof r.practice_areas_json === 'string'
            ? JSON.parse(r.practice_areas_json || '[]')
            : (r.practice_areas_json || []),
          languages: typeof r.languages_json === 'string'
            ? JSON.parse(r.languages_json || '[]')
            : (r.languages_json || ['Urdu', 'English']),
          consultationMode: r.consultation_mode,
          experienceYears: r.experience_years,
          verificationStatus: r.verification_status,
          verificationEvidence: r.verification_evidence || '',
          bio: r.bio,
          verifiedAt: r.verified_at,
          isDemo: Boolean(r.is_demo),
        })),
      });
    } catch (err) {
      console.error('[Get Lawyers Error]', err);
      res.status(500).json({ error: 'Unable to fetch lawyers directory.' });
    }
  });

  app.get('/api/lawyers/my-profile', authMiddleware, requireRole('lawyer'), async (req: AuthRequest, res) => {
    try {
      const row = (await dbQueryOne('SELECT * FROM lawyer_profiles WHERE user_id = ?', [req.user!.id])) as Record<string, unknown> | undefined;
      if (!row) {
        res.json({ profile: null });
        return;
      }
      res.json({
        profile: {
          id: row.id,
          userId: row.user_id,
          fullName: row.full_name,
          barCouncilNo: row.bar_council_no,
          province: row.province,
          city: row.city,
          practiceAreas: typeof row.practice_areas_json === 'string'
            ? JSON.parse(row.practice_areas_json || '[]')
            : (row.practice_areas_json || []),
          languages: typeof row.languages_json === 'string'
            ? JSON.parse(row.languages_json || '[]')
            : (row.languages_json || ['Urdu', 'English']),
          consultationMode: row.consultation_mode,
          experienceYears: row.experience_years,
          verificationStatus: row.verification_status,
          verificationEvidence: row.verification_evidence || '',
          bio: row.bio,
          verifiedAt: row.verified_at,
          isDemo: Boolean(row.is_demo),
        },
      });
    } catch (err) {
      console.error('[Get My Profile Error]', err);
      res.status(500).json({ error: 'Unable to fetch lawyer profile.' });
    }
  });

  app.put('/api/lawyers/my-profile', authMiddleware, requireRole('lawyer'), async (req: AuthRequest, res) => {
    try {
      const { fullName, barCouncilNo, province, city, practiceAreas, languages, consultationMode, experienceYears, bio, verificationEvidence } = req.body ?? {};
      const existing = (await dbQueryOne('SELECT * FROM lawyer_profiles WHERE user_id = ?', [req.user!.id])) as Record<string, unknown> | undefined;
      const nextBar = String(barCouncilNo || '').trim();
      const nextStatus = existing?.verification_status === 'approved' ? 'approved' : nextBar.length > 2 ? 'pending' : 'incomplete';

      if (existing) {
        await dbRun(
          `UPDATE lawyer_profiles SET full_name = ?, bar_council_no = ?, province = ?, city = ?,
           practice_areas_json = ?, languages_json = ?, consultation_mode = ?, experience_years = ?,
           verification_status = ?, verification_evidence = ?, bio = ? WHERE user_id = ?`,
          [
            String(fullName || existing.full_name),
            nextBar,
            String(province || existing.province),
            String(city || existing.city),
            JSON.stringify(Array.isArray(practiceAreas) ? practiceAreas : []),
            JSON.stringify(Array.isArray(languages) ? languages : ['Urdu', 'English']),
            String(consultationMode || 'Online & In-Person'),
            experienceYears ? Number(experienceYears) : null,
            nextStatus,
            verificationEvidence !== undefined ? String(verificationEvidence) : String(existing.verification_evidence || ''),
            String(bio || ''),
            req.user!.id,
          ]
        );
      }
      res.json({ ok: true, verificationStatus: nextStatus });
    } catch (err) {
      console.error('[Update My Profile Error]', err);
      res.status(500).json({ error: 'Unable to update lawyer profile.' });
    }
  });

  app.get('/api/consultations', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const u = req.user!;
      if (u.role === 'lawyer') {
        const lp = (await dbQueryOne('SELECT id FROM lawyer_profiles WHERE user_id = ?', [u.id])) as { id: string } | undefined;
        if (!lp) {
          res.json({ requests: [] });
          return;
        }
        const rows = (await dbQuery(
          `SELECT cr.*, u.name as citizen_name, c.title as case_title, c.description as case_description,
                  c.ai_summary, c.user_confirmed_summary, c.jurisdiction
           FROM consultation_requests cr
           JOIN users u ON u.id = cr.citizen_id
           JOIN cases c ON c.id = cr.case_id
           WHERE cr.lawyer_profile_id = ? ORDER BY cr.updated_at DESC`,
          [lp.id]
        )) as Array<Record<string, unknown>>;

        const enriched = await Promise.all(
          rows.map(async (r) => {
            const docIds = (typeof r.shared_doc_ids_json === 'string'
              ? JSON.parse(r.shared_doc_ids_json || '[]')
              : (r.shared_doc_ids_json || [])) as string[];
            const draftIds = (typeof r.shared_draft_ids_json === 'string'
              ? JSON.parse(r.shared_draft_ids_json || '[]')
              : (r.shared_draft_ids_json || [])) as string[];

            const sharedDocs = docIds.length
              ? await dbQuery(
                  `SELECT id, original_name, doc_type, raw_extracted_text, analysis_json FROM documents WHERE id IN (${docIds.map(() => '?').join(',')})`,
                  docIds
                )
              : [];
            const sharedDrafts = draftIds.length
              ? await dbQuery(
                  `SELECT id, title, content, status FROM drafts WHERE id IN (${draftIds.map(() => '?').join(',')})`,
                  draftIds
                )
              : [];
            return {
              id: r.id,
              citizenId: r.citizen_id,
              citizenName: r.citizen_name,
              lawyerProfileId: r.lawyer_profile_id,
              caseId: r.case_id,
              caseTitle: r.case_title,
              caseDescription: r.case_description,
              aiSummary: r.ai_summary,
              userConfirmedSummary: r.user_confirmed_summary,
              jurisdiction: r.jurisdiction,
              sharedDocIds: docIds,
              sharedDraftIds: draftIds,
              sharedDocs,
              sharedDrafts,
              consentGranted: Boolean(r.consent_granted),
              consentTimestamp: r.consent_timestamp,
              citizenNote: r.citizen_note,
              status: r.status,
              lawyerNotes: r.lawyer_notes,
              createdAt: r.created_at,
              updatedAt: r.updated_at,
            };
          })
        );
        res.json({ requests: enriched });
        return;
      }

      const rows = (await dbQuery(
        `SELECT cr.*, lp.full_name as lawyer_name, c.title as case_title
         FROM consultation_requests cr
         JOIN lawyer_profiles lp ON lp.id = cr.lawyer_profile_id
         JOIN cases c ON c.id = cr.case_id
         WHERE cr.citizen_id = ? ORDER BY cr.updated_at DESC`,
        [u.id]
      )) as Array<Record<string, unknown>>;
      res.json({
        requests: rows.map((r) => ({
          id: r.id,
          citizenId: r.citizen_id,
          lawyerProfileId: r.lawyer_profile_id,
          lawyerName: r.lawyer_name,
          caseId: r.case_id,
          caseTitle: r.case_title,
          sharedDocIds: typeof r.shared_doc_ids_json === 'string'
            ? JSON.parse(r.shared_doc_ids_json || '[]')
            : (r.shared_doc_ids_json || []),
          sharedDraftIds: typeof r.shared_draft_ids_json === 'string'
            ? JSON.parse(r.shared_draft_ids_json || '[]')
            : (r.shared_draft_ids_json || []),
          consentGranted: Boolean(r.consent_granted),
          consentTimestamp: r.consent_timestamp,
          citizenNote: r.citizen_note,
          status: r.status,
          lawyerNotes: r.lawyer_notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
    } catch (err) {
      console.error('[Get Consultations Error]', err);
      res.status(500).json({ error: 'Unable to fetch consultations.' });
    }
  });

  app.post('/api/consultations', authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { lawyerProfileId, caseId, sharedDocIds, sharedDraftIds, consentGranted, citizenNote } = req.body ?? {};
      if (!consentGranted) {
        res.status(400).json({ error: 'Explicit sharing consent is required before sending case information to a lawyer.' });
        return;
      }
      const lawyerExists = (await dbQueryOne('SELECT id, full_name FROM lawyer_profiles WHERE id = ?', [String(lawyerProfileId || '')])) as { id: string; full_name?: string } | undefined;
      if (!lawyerExists) {
        res.status(404).json({ error: 'Selected lawyer profile not found.' });
        return;
      }

      let finalCaseId = caseId ? String(caseId).trim() : '';
      if (!finalCaseId || finalCaseId === 'new') {
        finalCaseId = newId('cas');
        const autoTitle = lawyerExists.full_name ? `Consultation with ${lawyerExists.full_name}` : 'General Legal Consultation';
        const now = new Date().toISOString();
        await dbRun(
          `INSERT INTO cases (id, user_id, title, category, jurisdiction, status, description, created_at, updated_at)
           VALUES (?, ?, ?, 'Legal Consultation', ?, 'Active', ?, ?, ?)`,
          [finalCaseId, req.user!.id, autoTitle, req.user!.province || 'Federal', citizenNote ? String(citizenNote).slice(0, 200) : 'Direct legal review consultation', now, now]
        );
      } else {
        const ownedCase = await dbQueryOne('SELECT id FROM cases WHERE id = ? AND user_id = ?', [finalCaseId, req.user!.id]);
        if (!ownedCase) {
          finalCaseId = newId('cas');
          const now = new Date().toISOString();
          await dbRun(
            `INSERT INTO cases (id, user_id, title, category, jurisdiction, status, description, created_at, updated_at)
             VALUES (?, ?, 'Legal Consultation Review', 'Legal Consultation', ?, 'Active', ?, ?, ?)`,
            [finalCaseId, req.user!.id, req.user!.province || 'Federal', citizenNote ? String(citizenNote).slice(0, 200) : 'Direct legal review consultation', now, now]
          );
        }
      }

      const docIds: string[] = [];
      if (Array.isArray(sharedDocIds)) {
        for (const id of sharedDocIds) {
          const doc = await dbQueryOne('SELECT id FROM documents WHERE id = ? AND user_id = ?', [String(id), req.user!.id]);
          if (doc) docIds.push(String(id));
        }
      }
      const draftIds: string[] = [];
      if (Array.isArray(sharedDraftIds)) {
        for (const id of sharedDraftIds) {
          const draft = await dbQueryOne('SELECT id FROM drafts WHERE id = ? AND user_id = ?', [String(id), req.user!.id]);
          if (draft) draftIds.push(String(id));
        }
      }

      const now = new Date().toISOString();
      const id = newId('req');
      await dbRun(
        `INSERT INTO consultation_requests (
          id, citizen_id, lawyer_profile_id, case_id, shared_doc_ids_json, shared_draft_ids_json,
          consent_granted, consent_timestamp, citizen_note, status, lawyer_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'pending', '', ?, ?)`,
        [id, req.user!.id, String(lawyerProfileId), finalCaseId, JSON.stringify(docIds), JSON.stringify(draftIds), now, String(citizenNote || ''), now, now]
      );

      await dbRun(
        'INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          newId('evt'),
          finalCaseId,
          'lawyer_requested',
          'Consultation Requested with Explicit Consent',
          `Shared ${docIds.length} document(s) and ${draftIds.length} draft(s).`,
          now.slice(0, 10),
          now,
        ]
      );

      logAudit(req.user!.id, req.user!.role, 'consultation_requested', 'consultation_request', id, `Consented ${docIds.length} docs`);
      res.status(201).json({ id, caseId: finalCaseId });
    } catch (err) {
      console.error('[Post Consultation Error]', err);
      res.status(500).json({ error: 'Unable to create consultation request.' });
    }
  });

  app.patch('/api/consultations/:id', authMiddleware, requireRole('lawyer'), async (req: AuthRequest, res) => {
    try {
      const lp = (await dbQueryOne('SELECT id FROM lawyer_profiles WHERE user_id = ?', [req.user!.id])) as { id: string } | undefined;
      if (!lp) {
        res.status(403).json({ error: 'Lawyer profile not found.' });
        return;
      }
      const existing = (await dbQueryOne('SELECT * FROM consultation_requests WHERE id = ? AND lawyer_profile_id = ?', [req.params.id, lp.id])) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Consultation request not found.' });
        return;
      }
      const { status, lawyerNotes } = req.body ?? {};
      const nextStatus = status && ['pending', 'accepted', 'declined', 'completed'].includes(String(status))
        ? String(status)
        : String(existing.status);
      const now = new Date().toISOString();
      await dbRun(
        'UPDATE consultation_requests SET status = ?, lawyer_notes = ?, updated_at = ? WHERE id = ?',
        [nextStatus, lawyerNotes !== undefined ? String(lawyerNotes) : String(existing.lawyer_notes), now, req.params.id]
      );
      if (lawyerNotes) {
        await dbRun(
          'INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [newId('evt'), String(existing.case_id), 'lawyer_review', 'Lawyer Review Note Added', String(lawyerNotes).slice(0, 180), now.slice(0, 10), now]
        );
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('[Patch Consultation Error]', err);
      res.status(500).json({ error: 'Unable to update consultation request.' });
    }
  });

  // --- VOICE TRANSCRIPTION & TTS ---
  app.post('/api/voice/transcribe', authMiddleware, aiRateLimiter, audioUpload.single('audio'), async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No audio recording received.' });
        return;
      }
      const result = await transcribeVoiceAudio({
        base64Audio: file.buffer.toString('base64'),
        mimeType: file.mimetype || 'audio/webm',
        languageHint: req.body?.languageHint,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Speech transcription failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/voice/tts', authMiddleware, aiRateLimiter, async (req: AuthRequest, res) => {
    try {
      const { text, language } = req.body ?? {};
      if (!text || !String(text).trim()) {
        res.status(400).json({ error: 'No text provided for speech synthesis.' });
        return;
      }
      const result = await synthesizeSpeechAudio({
        text: String(text),
        language: language === 'ur' || language === 'roman' ? language : 'en',
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Text-to-speech failed.';
      res.status(500).json({ error: msg });
    }
  });

  // --- ADMIN WORKSPACE ---
  app.get('/api/admin/overview', authMiddleware, requireRole('admin'), async (req: AuthRequest, res) => {
    try {
      const users = (await dbQuery('SELECT id, email, name, role, province, city, is_demo, created_at FROM users ORDER BY created_at DESC')) as Array<Record<string, any>>;
      const lawyers = (await dbQuery('SELECT * FROM lawyer_profiles ORDER BY verification_status ASC')) as Array<Record<string, any>>;
      const sources = (await dbQuery('SELECT * FROM legal_sources ORDER BY jurisdiction ASC, title ASC')) as Array<Record<string, any>>;
      const services = (await dbQuery('SELECT * FROM government_services ORDER BY category ASC, title ASC')) as Array<Record<string, any>>;
      const reports = (await dbQuery('SELECT * FROM reported_content ORDER BY created_at DESC')) as Array<Record<string, any>>;
      const logs = (await dbQuery('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 40')) as Array<Record<string, any>>;
      const impactRows = (await dbQuery(
        `SELECT event_name, is_demo, COUNT(*) as event_count
         FROM impact_events
         GROUP BY event_name, is_demo
         ORDER BY event_count DESC`
      )) as Array<{ event_name: string; is_demo: number; event_count: number }>;
      const impact = {
        real: impactRows.filter((row) => Number(row.is_demo) === 0).map((row) => ({ eventName: row.event_name, count: Number(row.event_count) })),
        demo: impactRows.filter((row) => Number(row.is_demo) === 1).map((row) => ({ eventName: row.event_name, count: Number(row.event_count) })),
      };
      res.json({
        users: users.map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          province: u.province,
          city: u.city,
          isDemo: Boolean(u.is_demo),
          createdAt: u.created_at,
        })),
        lawyers: lawyers.map((l) => ({
          id: l.id,
          fullName: l.full_name,
          barCouncilNo: l.bar_council_no,
          province: l.province,
          city: l.city,
          verificationStatus: l.verification_status,
          verificationEvidence: l.verification_evidence || '',
          isDemo: Boolean(l.is_demo),
        })),
        sources: sources.map((s) => ({
          id: s.id,
          title: s.title,
          issuingAuthority: s.issuing_authority,
          officialUrl: s.official_url,
          jurisdiction: s.jurisdiction,
          category: s.category || '',
          topic: s.topic,
          reviewStatus: s.review_status,
          lastCheckedDate: s.last_checked_date,
          active: Boolean(s.active),
        })),
        services: services.map((sv) => ({
          id: sv.id,
          title: sv.title,
          category: sv.category,
          jurisdiction: sv.jurisdiction,
          district: sv.district,
          authority: sv.authority,
          officialUrl: sv.official_url,
          contactInfo: sv.contact_info || '',
          lastCheckedDate: sv.last_checked_date,
          sourceStatus: sv.source_status,
          active: Boolean(sv.active),
        })),
        reports: reports.map((r) => ({
          id: r.id,
          userId: r.user_id,
          module: r.module,
          referenceId: r.reference_id,
          reason: r.reason,
          status: r.status,
          adminNotes: r.admin_notes,
          createdAt: r.created_at,
        })),
        logs: logs.map((lg) => ({
          id: lg.id,
          actorUserId: lg.actor_user_id,
          actorRole: lg.actor_role,
          action: lg.action,
          targetType: lg.target_type,
          targetId: lg.target_id,
          details: lg.details,
          createdAt: lg.created_at,
        })),
        impact,
        isDemoAdmin: Boolean(req.user!.is_demo),
      });
    } catch (err) {
      console.error('[Admin Overview Error]', err);
      res.status(500).json({ error: 'Unable to fetch admin overview.' });
    }
  });

  app.patch('/api/admin/lawyers/:id/verify', authMiddleware, requireRole('admin'), requireRealAdmin, async (req: AuthRequest, res) => {
    try {
      const { status } = req.body ?? {};
      if (!['incomplete', 'pending', 'approved', 'rejected', 'expired'].includes(String(status))) {
        res.status(400).json({ error: 'Invalid verification status.' });
        return;
      }
      const now = new Date().toISOString();
      await dbRun(
        'UPDATE lawyer_profiles SET verification_status = ?, verified_by = ?, verified_at = ? WHERE id = ?',
        [String(status), req.user!.id, status === 'approved' ? now : null, req.params.id]
      );
      logAudit(req.user!.id, 'admin', 'lawyer_verification_updated', 'lawyer_profile', req.params.id, `Status set to ${status}`);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Verify Lawyer Error]', err);
      res.status(500).json({ error: 'Unable to update verification status.' });
    }
  });

  app.post('/api/admin/sources', authMiddleware, requireRole('admin'), requireRealAdmin, async (req: AuthRequest, res) => {
    try {
      const { title, issuingAuthority, officialUrl, jurisdiction, province, category, topic, reviewStatus, summary, keyProvisions, documentContent, sourceProvenance } = req.body ?? {};
      if (!title || !officialUrl || !jurisdiction) {
        res.status(400).json({ error: 'Title, official URL, and jurisdiction are required.' });
        return;
      }
      const id = newId('src');
      const today = new Date().toISOString().slice(0, 10);
      await dbRun(
        `INSERT INTO legal_sources (
          id, title, issuing_authority, official_url, jurisdiction, province, source_type, topic, category,
          publication_date, effective_date, amendment_status, last_checked_date, review_status,
          summary, key_provisions, document_content, source_provenance, version, active
        ) VALUES (?, ?, ?, ?, ?, ?, 'Official Legislation', ?, ?, ?, ?, 'Added by Admin Steward', ?, ?, ?, ?, ?, ?, '1.0', 1)`,
        [
          id,
          String(title).trim(),
          String(issuingAuthority || 'Official Authority'),
          String(officialUrl).trim(),
          String(jurisdiction),
          String(province || jurisdiction),
          String(topic || 'General'),
          String(category || topic || 'General Legislation'),
          today,
          today,
          today,
          String(reviewStatus || 'under_review'),
          String(summary || ''),
          String(keyProvisions || ''),
          String(documentContent || ''),
          String(sourceProvenance || 'Admin Knowledge Steward Ingestion'),
        ]
      );
      const chunkCount = rebuildSourceChunks(id);
      logAudit(req.user!.id, 'admin', 'legal_source_added', 'legal_source', id, `${String(title)} (${chunkCount} chunks indexed)`);
      res.status(201).json({ id, chunksIndexed: chunkCount });
    } catch (err) {
      console.error('[Admin Add Source Error]', err);
      res.status(500).json({ error: 'Unable to add legal source.' });
    }
  });

  app.patch('/api/admin/sources/:id', authMiddleware, requireRole('admin'), requireRealAdmin, async (req: AuthRequest, res) => {
    try {
      const targetId = String(req.params.id);
      const { reviewStatus, active } = req.body ?? {};
      const existing = (await dbQueryOne('SELECT * FROM legal_sources WHERE id = ?', [targetId])) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Source not found.' });
        return;
      }
      const validStatuses = new Set(['official', 'secondary', 'under_review', 'not_verified', 'superseded', 'unavailable', 'archived']);
      const nextStatus = reviewStatus && validStatuses.has(String(reviewStatus)) ? String(reviewStatus) : String(existing.review_status);
      await dbRun(
        'UPDATE legal_sources SET review_status = ?, active = ?, last_checked_date = ? WHERE id = ?',
        [
          nextStatus,
          active !== undefined ? (active ? 1 : 0) : Number(existing.active),
          new Date().toISOString().slice(0, 10),
          targetId,
        ]
      );
      rebuildSourceChunks(targetId);
      logAudit(req.user!.id, 'admin', 'legal_source_updated', 'legal_source', targetId, `Status=${nextStatus}`);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Update Source Error]', err);
      res.status(500).json({ error: 'Unable to update legal source.' });
    }
  });

  app.patch('/api/admin/services/:id', authMiddleware, requireRole('admin'), requireRealAdmin, async (req: AuthRequest, res) => {
    try {
      const targetId = String(req.params.id);
      const { sourceStatus, active } = req.body ?? {};
      const existing = (await dbQueryOne('SELECT * FROM government_services WHERE id = ?', [targetId])) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Government service not found.' });
        return;
      }
      await dbRun(
        'UPDATE government_services SET source_status = ?, active = ?, last_checked_date = ? WHERE id = ?',
        [
          sourceStatus ? String(sourceStatus) : String(existing.source_status),
          active !== undefined ? (active ? 1 : 0) : Number(existing.active),
          new Date().toISOString().slice(0, 10),
          targetId,
        ]
      );
      logAudit(req.user!.id, 'admin', 'government_service_updated', 'government_service', targetId);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Service Update Error]', err);
      res.status(500).json({ error: 'Unable to update government service.' });
    }
  });

  app.patch('/api/admin/reports/:id', authMiddleware, requireRole('admin'), requireRealAdmin, async (req: AuthRequest, res) => {
    try {
      const targetId = String(req.params.id);
      const { status, adminNotes } = req.body ?? {};
      await dbRun(
        'UPDATE reported_content SET status = ?, admin_notes = ? WHERE id = ?',
        [String(status || 'reviewed'), String(adminNotes || ''), targetId]
      );
      logAudit(req.user!.id, 'admin', 'report_reviewed', 'reported_content', targetId);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Review Report Error]', err);
      res.status(500).json({ error: 'Unable to review report.' });
    }
  });

  // Error handler for Multer / JSON parsing
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: err.message || 'Invalid request.' });
  });

  // Serve static frontend build if present (e.g. for combined deployment or preview)
  const candidateDirs = [
    process.env.STATIC_DIR,
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(process.cwd(), 'dist'),
    path.resolve(process.cwd(), 'public'),
    path.resolve(import.meta.dirname, '../../frontend/dist'),
  ].filter(Boolean) as string[];

  const distDir = candidateDirs.find((dir) => fs.existsSync(dir) && fs.existsSync(path.join(dir, 'index.html')));

  if (distDir) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'AAGAHI Backend API',
        status: 'running',
        health: '/api/health',
      });
    });
  }

  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`AAGAHI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AAGAHI server:', err);
  process.exit(1);
});
