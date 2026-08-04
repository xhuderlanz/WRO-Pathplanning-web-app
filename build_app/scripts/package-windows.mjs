import { mkdir, copyFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(
  await import('node:fs/promises').then((fs) =>
    fs.readFile(path.join(root, 'package.json'), 'utf8')
  )
);

const version = pkg.version;
const setupName = `WRO-Planner-Setup-${version}.exe`;
const tempOut = path.join(tmpdir(), 'wro-planner-release');
const localOut = path.join(root, 'release');

// Prefer %TEMP% to avoid OneDrive file-lock (EPERM) during electron-builder unpack
console.log(`Empaquetando en: ${tempOut}`);
const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['electron-builder', '--win', 'nsis', `--config.directories.output=${tempOut}`],
  { cwd: root, stdio: 'inherit', shell: true }
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

const src = path.join(tempOut, setupName);
if (!existsSync(src)) {
  console.error(`No se encontró el instalador: ${src}`);
  process.exit(1);
}

await mkdir(localOut, { recursive: true });
const dest = path.join(localOut, setupName);
await copyFile(src, dest);
console.log(`\nInstalador listo:\n  ${dest}`);
