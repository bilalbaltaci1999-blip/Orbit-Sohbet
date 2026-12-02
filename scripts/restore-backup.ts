import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { resolveDbPath } from '../src/db/database.ts';

function parseArgs() {
  const args = process.argv.slice(2);
  let backupPath = '';
  let targetPath = '';
  let confirm = false;
  for (const arg of args) {
    if (arg.startsWith('--backup=')) backupPath = arg.slice('--backup='.length);
    else if (arg.startsWith('--target=')) targetPath = arg.slice('--target='.length);
    else if (arg === '--confirm') confirm = true;
  }
  return { backupPath, targetPath, confirm };
}

export async function verifyAndRestoreBackup(options: {
  backupPath: string;
  targetDbPath: string;
}): Promise<{ preRestoreSnapshotPath: string | null; counts: { users: number; servers: number; channels: number; roles: number } }> {
  const resolvedBackup = path.resolve(options.backupPath);
  const resolvedTarget = path.resolve(options.targetDbPath);

  if (!fs.existsSync(resolvedBackup)) {
    throw new Error(`Yedek dosyası bulunamadı: ${resolvedBackup}`);
  }

  // 1. Verify backup integrity strictly read-only before touching target
  const verifyDb = new Database(resolvedBackup, { readonly: true });
  let counts: { users: number; servers: number; channels: number; roles: number };
  try {
    const check = verifyDb.pragma('integrity_check', { simple: true }) as string;
    if (check !== 'ok') {
      throw new Error(`Yedek dosyası bütünlük kontrolünden geçemedi: ${check}`);
    }
    counts = {
      users: (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number }).cnt,
      servers: (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM servers`).get() as { cnt: number }).cnt,
      channels: (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM channels`).get() as { cnt: number }).cnt,
      roles: (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM roles`).get() as { cnt: number }).cnt,
    };
  } finally {
    verifyDb.close();
  }

  // 2. Preserve current target DB with a hot pre-restore snapshot before replacing
  let preRestoreSnapshotPath: string | null = null;
  const targetDir = path.dirname(resolvedTarget);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  if (fs.existsSync(resolvedTarget)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    preRestoreSnapshotPath = `${resolvedTarget}.pre-restore-${stamp}.db`;
    const curDb = new Database(resolvedTarget);
    try {
      curDb.pragma('wal_checkpoint(TRUNCATE)');
      await curDb.backup(preRestoreSnapshotPath);
    } finally {
      curDb.close();
    }
  }

  // 3. Copy verified backup cleanly to a temp file in target directory, then swap atomically
  const stagingPath = `${resolvedTarget}.restoring-${Date.now()}.db`;
  fs.copyFileSync(resolvedBackup, stagingPath);
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${resolvedTarget}${suffix}`;
    if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
  }
  fs.renameSync(stagingPath, resolvedTarget);

  return { preRestoreSnapshotPath, counts };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename || '');
if (isMain) {
  const { backupPath, targetPath, confirm } = parseArgs();
  if (!backupPath || !confirm) {
    console.error(
      'Kullanım: npx tsx scripts/restore-backup.ts --backup=<yedek-dosya-yolu> [--target=<hedef-db>] --confirm'
    );
    process.exit(1);
  }
  const resolvedTarget = targetPath || resolveDbPath();
  verifyAndRestoreBackup({ backupPath, targetDbPath: resolvedTarget })
    .then((res) => {
      console.log('Geri yükleme başarıyla tamamlandı:', {
        targetDb: resolvedTarget,
        preRestoreSnapshotPath: res.preRestoreSnapshotPath,
        counts: res.counts,
      });
    })
    .catch((err) => {
      console.error('Geri yükleme hatası:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
