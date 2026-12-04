import { spawn } from 'node:child_process';

export function run(
  binary: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-500_000);
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve({ stdout, stderr })
        : reject(new Error(`${binary} (${code}): ${stderr.slice(-3500)}`)),
    );
  });
}
export const ffmpeg = (args: string[]) =>
  run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-hide_banner',
    '-nostdin',
    ...args,
  ]);
export const ffprobe = (args: string[]) =>
  run(process.env.FFPROBE_PATH || 'ffprobe', ['-v', 'error', ...args]);
