import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import {
  auditEnvDocumentationSync,
  formatOrbitEnvStartupReport,
  ORBIT_ENV_CATALOG,
  validateOrbitEnvironment,
} from '../src/lib/orbitEnv.ts';

const ROOT = process.cwd();

function readTextSafe(relPath: string): string {
  const full = path.resolve(ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8');
}

function readLocalDotEnv(): Record<string, string> {
  const raw = readTextSafe('.env');
  if (!raw) return {};
  return dotenv.parse(raw);
}

function collectSourceFiles(dirRel: string, exts: Set<string>): string[] {
  const startDir = path.resolve(ROOT, dirRel);
  if (!fs.existsSync(startDir)) return [];
  const results: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (exts.has(path.extname(entry.name))) {
        results.push(full);
      }
    }
  };

  walk(startDir);
  return results;
}

function scanForAccidentalSecrets(): string[] {
  const findings: string[] = [];
  const candidateFiles = [
    ...collectSourceFiles('src', new Set(['.ts', '.tsx', '.js', '.jsx'])),
    ...collectSourceFiles('api', new Set(['.ts', '.js'])),
    ...collectSourceFiles('scripts', new Set(['.ts', '.js'])),
    path.resolve(ROOT, 'server.ts'),
    path.resolve(ROOT, '.env.example'),
    path.resolve(ROOT, 'ENVIRONMENT_VARIABLES.md'),
  ].filter((f) => fs.existsSync(f));

  const secretLiteralPatterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'Ozel PEM anahtari', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    { label: 'GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
    { label: 'Acik sk- anahtari', regex: /\bsk-[A-Za-z0-9]{24,}\b/ },
    { label: 'Gemini API anahtari sabiti', regex: /GEMINI_API_KEY\s*=\s*["']?[A-Za-z0-9_-]{20,}/ },
    { label: 'SMTP parola sabiti', regex: /SMTP_PASS\s*=\s*["']?[^\s#"'<]{8,}/ },
  ];

  for (const file of candidateFiles) {
    const rel = path.relative(ROOT, file);
    if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const { label, regex } of secretLiteralPatterns) {
      if (regex.test(content)) {
        findings.push(`${rel}: ${label} tespiti`);
      }
    }
    if (
      rel.startsWith(`src${path.sep}`) &&
      /import\.meta\.env\.VITE_KLIPY_API_KEY|import\.meta\.env\.GEMINI_API_KEY/.test(content)
    ) {
      findings.push(`${rel}: Istemci kodunda gizli degisken erisimi`);
    }
  }

  return findings;
}

function checkGitignoreRules(gitignoreContent: string): string[] {
  const requiredLines = ['.env', '.env.*', '.env*.local', '!.env.example'];
  const lines = new Set(gitignoreContent.split(/\r?\n/).map((l) => l.trim()));
  return requiredLines.filter((rule) => !lines.has(rule));
}

function findScatteredEnvAccesses(): string[] {
  const scattered: string[] = [];
  const srcFiles = collectSourceFiles('src', new Set(['.ts', '.tsx', '.js', '.jsx']));
  const allowedClientConfigFile = `src${path.sep}lib${path.sep}orbitConfig.ts`;

  for (const file of srcFiles) {
    const rel = path.relative(ROOT, file);
    if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx') || rel === allowedClientConfigFile) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    if (/\bimport\.meta\b[^;]*\benv\b/.test(content)) {
      scattered.push(`${rel}: Dogrudan import.meta.env erisimi (yalnizca src/lib/orbitConfig.ts kullanilmali)`);
    }
    if (/\bprocess\.env\b/.test(content)) {
      scattered.push(`${rel}: Istemci kodunda dogrudan process.env erisimi`);
    }
  }

  return scattered;
}

function main() {
  const fileEnv = readLocalDotEnv();
  const combinedEnv: Record<string, string | undefined> = { ...fileEnv, ...process.env };

  let fbProjectId = '';
  let fbSenderId = '';
  const fbRaw = readTextSafe('firebase-applet-config.json');
  if (fbRaw) {
    try {
      const parsed = JSON.parse(fbRaw) as { projectId?: string; messagingSenderId?: string };
      fbProjectId = parsed.projectId || '';
      fbSenderId = parsed.messagingSenderId || '';
    } catch {
      // ignore
    }
  }

  const report = validateOrbitEnvironment(combinedEnv, {
    hasDefaultFirebaseConfig: Boolean(fbProjectId),
    defaultFirebaseProjectId: fbProjectId,
    defaultMessagingSenderId: fbSenderId,
  });

  console.log('=== ORBIT ORTAM DEGISKENI DENETIMI ===');
  console.log(formatOrbitEnvStartupReport(report));
  console.log(
    `[Katalog] Toplam: ${ORBIT_ENV_CATALOG.length} (Kanonik: ${report.canonicalVariablesCount}, Eski Takma Ad: ${report.aliasVariablesCount})`
  );

  const envExample = readTextSafe('.env.example');
  const envDocs = readTextSafe('ENVIRONMENT_VARIABLES.md');
  const gitignore = readTextSafe('.gitignore');

  const docSync = auditEnvDocumentationSync(envExample, envDocs);
  const missingGitignoreRules = checkGitignoreRules(gitignore);
  const secretFindings = scanForAccidentalSecrets();
  const scatteredFindings = findScatteredEnvAccesses();

  let hasFailure = !report.ok;

  if (!docSync.ok) {
    hasFailure = true;
    if (docSync.missingInEnvExample.length > 0) {
      console.error('[Dokumantasyon] .env.example icinde eksik:', docSync.missingInEnvExample.join(', '));
    }
    if (docSync.missingInDocsMarkdown.length > 0) {
      console.error(
        '[Dokumantasyon] ENVIRONMENT_VARIABLES.md icinde eksik:',
        docSync.missingInDocsMarkdown.join(', ')
      );
    }
    if (docSync.potentialSecretsInEnvExample.length > 0) {
      console.error(
        '[Guvenlik] .env.example icinde supheli gercek deger:',
        docSync.potentialSecretsInEnvExample.join(', ')
      );
    }
  } else {
    console.log('[Dokumantasyon] .env.example ve ENVIRONMENT_VARIABLES.md tam senkron.');
  }

  if (missingGitignoreRules.length > 0) {
    hasFailure = true;
    console.error('[Gitignore] Eksik kurallar:', missingGitignoreRules.join(', '));
  } else {
    console.log('[Gitignore] .env dosyalari guvenli sekilde disarida birakildi.');
  }

  if (secretFindings.length > 0) {
    hasFailure = true;
    console.error('[Guvenlik Taramasi] Supheli bulgular:', secretFindings.join(' | '));
  } else {
    console.log('[Guvenlik Taramasi] Kaynak kodda gomulu gizli anahtar bulunmadi.');
  }

  if (scatteredFindings.length > 0) {
    hasFailure = true;
    console.error('[Merkezilesme] Daginik degisken erisimi:', scatteredFindings.join(' | '));
  } else {
    console.log('[Merkezilesme] Tum istemci ve sunucu degiskenleri tek merkezden okunuyor.');
  }

  if (hasFailure) {
    process.exit(1);
  }
  console.log('[Sonuc] Orbit ortam ve dokumantasyon denetimi basarili.');
}

main();
