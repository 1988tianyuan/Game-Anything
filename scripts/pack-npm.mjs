import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readSite, stageReadmes } from './sync-readme-links.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function pack(cwd, destination) {
  const args = ['pack', '--ignore-scripts', '--json', '--pack-destination', destination];
  return JSON.parse(execFileSync('npm', args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' }));
}

export async function packNpm({ destination = '.', release = false, siteConfig } = {}) {
  const site = siteConfig ?? JSON.parse(await readFile(join(root, 'site.json'), 'utf8'));
  if (release && !readSite(site).github) {
    throw new Error('Set site.json repo before packing a registry release.');
  }

  const scratch = await mkdtemp(join(tmpdir(), 'ga-npm-'));
  try {
    const [raw] = pack(root, scratch);
    const extraction = join(scratch, 'extracted');
    await mkdir(extraction);
    // Use System32's bsdtar on Windows: install.sh runs under Git Bash, whose
    // GNU tar reads a C:\... archive path as a remote host path and fails.
    const tarBin = process.platform === 'win32'
      ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar';
    execFileSync(tarBin, ['-xzf', join(scratch, raw.filename), '-C', extraction]);
    const stage = join(extraction, 'package');
    await stageReadmes(stage, {
      source: stage,
      siteConfig: site,
      localFiles: release ? undefined : raw.files.map(({ path }) => path),
    });
    return pack(stage, resolve(destination));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      'pack-destination': { type: 'string' },
      release: { type: 'boolean' },
      json: { type: 'boolean' },
    } });
    const result = await packNpm({ destination: values['pack-destination'], release: values.release });
    console.log(values.json ? JSON.stringify(result) : result[0].filename);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
