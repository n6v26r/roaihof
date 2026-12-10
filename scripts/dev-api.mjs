import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnv } from 'vite';

// Vite loads these only on the server; no Redis credentials enter the bundle.
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env, GOCACHE: process.env.GOCACHE || join(tmpdir(), 'roaihof-gocache') };
const directory = await mkdtemp(join(tmpdir(), 'roaihof-api-'));
const binary = join(directory, process.platform === 'win32' ? 'api.exe' : 'api');
let child;
let stopping = false;

const stop = signal => {
  stopping = true;
  child?.kill(signal);
};
const onInterrupt = () => stop('SIGINT');
const onTerminate = () => stop('SIGTERM');
process.on('SIGINT', onInterrupt);
process.on('SIGTERM', onTerminate);

function run(command, args) {
  return new Promise((resolve, reject) => {
    child = spawn(command, args, { stdio: 'inherit', env });
    child.once('error', reject);
    child.once('close', code => {
      child = undefined;
      resolve(code ?? (stopping ? 0 : 1));
    });
  });
}

try {
  // Spawn the executable itself so stopping this wrapper also stops the server.
  // `go run` adds an intermediate process that can leave its listener running.
  const buildCode = await run('go', ['build', '-o', binary, './cmd/roaihof-api']);
  process.exitCode = buildCode;
  if (buildCode === 0 && !stopping) process.exitCode = await run(binary, []);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await rm(directory, { recursive: true, force: true });
  process.off('SIGINT', onInterrupt);
  process.off('SIGTERM', onTerminate);
}
