import fs from 'fs';
import http from 'http';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { createOrbitApp } from '../../server.ts';
import { buildOrbitApiUrl, normalizeOrbitApiBaseUrl } from './apiBase';
import { getOrbitClientConfig } from './orbitConfig';
import {
  auditEnvDocumentationSync,
  ORBIT_ENV_CATALOG,
  ORBIT_ENV_KEYS,
  parseAllowedCorsOrigins,
  validateOrbitEnvironment,
} from './orbitEnv';

const ROOT = process.cwd();

function readRootFile(rel: string): string {
  return fs.readFileSync(path.resolve(ROOT, rel), 'utf8');
}

describe('Orbit Central Environment Variable System', () => {
  const serversToClose: http.Server[] = [];

  afterEach(async () => {
    while (serversToClose.length > 0) {
      const srv = serversToClose.pop();
      if (srv) {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
      }
    }
  });

  it('keeps .env.example and ENVIRONMENT_VARIABLES.md in sync without real secrets', () => {
    const envExample = readRootFile('.env.example');
    const envDocs = readRootFile('ENVIRONMENT_VARIABLES.md');

    const audit = auditEnvDocumentationSync(envExample, envDocs);
    expect(audit.missingInEnvExample).toEqual([]);
    expect(audit.missingInDocsMarkdown).toEqual([]);
    expect(audit.potentialSecretsInEnvExample).toEqual([]);
    expect(audit.ok).toBe(true);

    // Verify all 25 canonical catalog variables are documented in markdown
    expect(ORBIT_ENV_CATALOG.length).toBe(25);
    for (const def of ORBIT_ENV_CATALOG) {
      expect(envDocs.includes(def.name)).toBe(true);
    }
  });

  it('excludes real env files in .gitignore while tracking .env.example', () => {
    const gitignore = readRootFile('.gitignore');
    const lines = gitignore.split(/\r?\n/).map((l) => l.trim());
    expect(lines).toContain('.env');
    expect(lines).toContain('.env.*');
    expect(lines).toContain('.env*.local');
    expect(lines).toContain('.env.local');
    expect(lines).toContain('.env.production');
    expect(lines).toContain('.env.development.local');
    expect(lines).toContain('.vercel/');
    expect(lines).toContain('!.env.example');
  });

  it('validates Vercel deployment config and serverless entrypoint presence', () => {
    const vercelRaw = readRootFile('vercel.json');
    const parsed = JSON.parse(vercelRaw) as {
      buildCommand?: string;
      outputDirectory?: string;
      rewrites?: Array<{ source: string; destination: string }>;
      headers?: Array<{ source: string }>;
    };
    expect(parsed.buildCommand).toBe('npm run build');
    expect(parsed.outputDirectory).toBe('dist');
    expect(parsed.rewrites).toContainEqual({
      source: '/api/(.*)',
      destination: '/api/index',
    });
    expect(parsed.rewrites).toContainEqual({
      source: '/(.*)',
      destination: '/index.html',
    });
    expect(fs.existsSync(path.resolve(ROOT, 'api/index.ts'))).toBe(true);
  });

  it('handles missing optional/conditional variables gracefully without failing core app', () => {
    const report = validateOrbitEnvironment(
      { NODE_ENV: 'development' },
      { hasDefaultFirebaseConfig: true, defaultFirebaseProjectId: 'orbit-sohbet-d08fe' }
    );

    expect(report.ok).toBe(true);
    expect(report.services.firebase.status).toBe('ready');
    expect(report.services.gemini.status).toBe('disabled');
    expect(report.services.smtpOtp.status).toBe('disabled');
    expect(report.services.klipy.status).toBe('degraded');
    expect(report.missingConditional).toContain('GEMINI_API_KEY');
    expect(report.missingConditional).toContain('SMTP_HOST');
  });

  it('flags missing Firebase project when default config is absent and warns on production OTP secret', () => {
    const report = validateOrbitEnvironment({ NODE_ENV: 'production' }, { hasDefaultFirebaseConfig: false });

    expect(report.ok).toBe(false);
    expect(report.missingRequired).toContain('VITE_FIREBASE_PROJECT_ID');
    expect(report.services.firebase.status).toBe('disabled');
    expect(report.securityWarnings.some((w) => w.includes('OTP_HMAC_SECRET'))).toBe(true);
  });

  it('detects invalid variable formats, placeholders, forbidden client secrets, and wildcard CORS', () => {
    const report = validateOrbitEnvironment(
      {
        PORT: '99999',
        NODE_ENV: 'production',
        VITE_API_BASE_URL: 'ftp://invalid-scheme',
        CORS_ALLOWED_ORIGINS: '*, https://orbit.vercel.app',
        GEMINI_API_KEY: 'your_gemini_api_key_here',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: 'not-a-port',
        SMTP_SECURE: 'maybe',
        SMTP_FROM_EMAIL: 'invalid-email',
        VITE_KLIPY_API_KEY: 'legacy-klipy-token-1234',
      },
      { hasDefaultFirebaseConfig: true, defaultFirebaseProjectId: 'orbit-sohbet-d08fe' }
    );

    expect(report.ok).toBe(false);
    const badVars = new Set(report.formatIssues.map((i) => i.variable));
    expect(badVars.has('PORT')).toBe(true);
    expect(badVars.has('VITE_API_BASE_URL')).toBe(true);
    expect(badVars.has('CORS_ALLOWED_ORIGINS')).toBe(true);
    expect(badVars.has('GEMINI_API_KEY')).toBe(true);
    expect(badVars.has('SMTP_PORT')).toBe(true);
    expect(badVars.has('SMTP_SECURE')).toBe(true);
    expect(badVars.has('SMTP_FROM_EMAIL')).toBe(true);
    expect(report.securityWarnings.some((w) => w.includes('VITE_KLIPY_API_KEY'))).toBe(true);
    expect(report.securityWarnings.some((w) => w.includes('CORS_ALLOWED_ORIGINS'))).toBe(true);
  });

  it('builds client API URLs for both same-origin and external multi-account AI Studio backends', () => {
    expect(normalizeOrbitApiBaseUrl('https://orbit-central.vercel.app///')).toBe(
      'https://orbit-central.vercel.app'
    );
    expect(normalizeOrbitApiBaseUrl('not-a-url')).toBe('');
    expect(buildOrbitApiUrl('/api/gemini/assist', '')).toBe('/api/gemini/assist');
    expect(buildOrbitApiUrl('/api/gemini/assist', 'https://orbit-central.vercel.app/')).toBe(
      'https://orbit-central.vercel.app/api/gemini/assist'
    );
  });

  it('parses CORS allowlist cleanly and never permits wildcard origins', () => {
    const parsed = parseAllowedCorsOrigins(
      'https://account-a.run.app, https://account-b.vercel.app/path, *, javascript:alert(1)'
    );
    expect(parsed.origins).toEqual(['https://account-a.run.app', 'https://account-b.vercel.app']);
    expect(parsed.hasWildcard).toBe(true);
    expect(parsed.invalidEntries).toContain('*');
    expect(parsed.invalidEntries).toContain('javascript:alert(1)');
  });

  it('serves /api/health/env, /api/gemini/*, auth guard, and CORS isolation without leaking secrets', async () => {
    const fakeGeminiSecret = 'DUMMY_SECRET_SHOULD_NEVER_APPEAR_IN_HTTP_BODY_999';
    const fakeSmtpPass = 'DUMMY_SMTP_PASS_NEVER_LEAK_777';

    const { app } = await createOrbitApp({
      enableViteMiddleware: false,
      serveStatic: false,
      silentStartupLog: true,
      envOverrides: {
        GEMINI_API_KEY: fakeGeminiSecret,
        SMTP_HOST: 'smtp.example.org',
        SMTP_USER: 'mailer@orbit.chat',
        SMTP_PASS: fakeSmtpPass,
        SMTP_PORT: '587',
        SMTP_SECURE: 'false',
        CORS_ALLOWED_ORIGINS: 'https://second-aistudio-account.run.app',
      },
    });

    const server = http.createServer(app);
    serversToClose.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Env health endpoint works and leaks zero secrets
    const healthRes = await fetch(`${baseUrl}/api/health/env`, {
      headers: { Origin: 'https://second-aistudio-account.run.app' },
    });
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('access-control-allow-origin')).toBe(
      'https://second-aistudio-account.run.app'
    );
    const healthText = await healthRes.text();
    expect(healthText).not.toContain(fakeGeminiSecret);
    expect(healthText).not.toContain(fakeSmtpPass);
    const healthJson = JSON.parse(healthText) as {
      ok: boolean;
      services: { gemini: { status: string }; smtpOtp: { configured: boolean } };
    };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.services.gemini.status).toBe('ready');
    expect(healthJson.services.smtpOtp.configured).toBe(true);

    // 2. Disallowed origin gets no CORS header and never wildcard *
    const blockedOriginRes = await fetch(`${baseUrl}/api/gemini/status`, {
      headers: { Origin: 'https://unauthorized-origin.example.com' },
    });
    expect(blockedOriginRes.status).toBe(200);
    expect(blockedOriginRes.headers.get('access-control-allow-origin')).toBeNull();
    const geminiStatus = (await blockedOriginRes.json()) as { configured: boolean; model: string };
    expect(geminiStatus.configured).toBe(true);
    expect(geminiStatus.model).toBe('gemini-4-hydrogen');

    // 3. Unauthenticated /api/gemini/assist is blocked with 401
    const unauthAssist = await fetch(`${baseUrl}/api/gemini/assist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Merhaba Orbit' }),
    });
    expect(unauthAssist.status).toBe(401);
  });

  it('reports gemini configured=false gracefully when GEMINI_API_KEY is missing', async () => {
    const { app } = await createOrbitApp({
      enableViteMiddleware: false,
      serveStatic: false,
      silentStartupLog: true,
      envOverrides: {
        GEMINI_API_KEY: undefined,
      },
    });

    const server = http.createServer(app);
    serversToClose.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    const res = await fetch(`http://127.0.0.1:${port}/api/gemini/status`);
    const body = (await res.json()) as { ok: boolean; configured: boolean };
    expect(body.ok).toBe(true);
    expect(body.configured).toBe(false);
  });

  it('resolves all client variables from central orbitConfig and enforces GitHub CI verification', () => {
    expect(ORBIT_ENV_KEYS.length).toBe(ORBIT_ENV_CATALOG.length);

    const cfg = getOrbitClientConfig({
      VITE_ORBIT_MAINTENANCE: 'true',
      VITE_API_BASE_URL: 'https://orbit-api.vercel.app/',
      VITE_FIREBASE_VAPID_KEY: 'BPublicVapidKeyExample123456',
      VITE_FIREBASE_PROJECT_ID: 'custom-orbit-proj',
    });

    expect(cfg.maintenanceMode).toBe(true);
    expect(cfg.apiBaseUrl).toBe('https://orbit-api.vercel.app');
    expect(cfg.vapidPublicKey).toBe('BPublicVapidKeyExample123456');
    expect(cfg.firebaseOptions.projectId).toBe('custom-orbit-proj');

    const workflow = readRootFile('.github/workflows/orbit-verify.yml');
    expect(workflow).toContain('npm run env:check');
    expect(workflow).toContain('npm run lint');
    expect(workflow).toContain('npm test');
    expect(workflow).toContain('npm run build');
  });
});
