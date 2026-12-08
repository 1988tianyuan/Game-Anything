import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const plain = /^[\w@+=:,./\\-]+$/;

/**
 * Says how to start npm, npx or tar on a platform.
 *
 * On Windows npm and npx are `.cmd` shims, which only a shell can start. The shell joins
 * arguments without quoting them, so each one is quoted here: a temp folder under
 * `C:\Users\Jane Doe` stays one argument. Windows paths cannot contain `"`.
 * Git Bash puts GNU tar first on PATH, and it reads `C:\...` as a remote host,
 * so tar is System32's bsdtar (shipped since Windows 10 1803).
 *
 * Args:
 *   tool: 'npm', 'npx' or 'tar'.
 *   args: Arguments for the tool.
 *   platform: The platform to plan for.
 *   env: Environment that holds SystemRoot.
 *
 * Returns:
 *   { file, args, shell } for execFileSync or spawnSync.
 */
export function toolCommand(tool, args, platform = process.platform, env = process.env) {
  if (platform !== 'win32') return { file: tool, args, shell: false };
  if (tool === 'tar') return { file: join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), args, shell: false };
  const line = [tool, ...args].map((arg) => (plain.test(arg) ? arg : `"${arg}"`)).join(' ');
  return { file: line, args: [], shell: true };
}

/**
 * Runs npm, npx or tar with execFileSync on any platform.
 *
 * Args:
 *   tool: 'npm', 'npx' or 'tar'.
 *   args: Arguments for the tool.
 *   options: execFileSync options; `shell` is set here.
 *
 * Returns:
 *   What execFileSync returns.
 */
export function runTool(tool, args, options = {}) {
  const command = toolCommand(tool, args);
  return execFileSync(command.file, command.args, { ...options, shell: command.shell });
}
