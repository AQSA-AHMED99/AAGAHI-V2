import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

console.log('====================================================');
console.log(' Starting AAGAHI Development Environment');
console.log(' Backend API:     http://localhost:3000');
console.log(' Frontend Client: http://localhost:5173');
console.log('====================================================\n');

function runProcess(name, cmd, args, cwd, colorPrefix) {
  const child = spawn(cmd, args, {
    cwd,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().split('\n');
    for (const line of lines) {
      if (line.trim().length > 0) {
        console.log(`${colorPrefix}[${name}]\x1b[0m ${line}`);
      }
    }
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().split('\n');
    for (const line of lines) {
      if (line.trim().length > 0) {
        console.error(`${colorPrefix}[${name}]\x1b[0m ${line}`);
      }
    }
  });

  child.on('error', (err) => {
    console.error(`[${name}] Process error:`, err);
  });

  return child;
}

const backendProcess = runProcess(
  'backend',
  npmCmd,
  ['run', 'dev'],
  path.join(rootDir, 'backend'),
  '\x1b[34m' // Blue
);

const frontendProcess = runProcess(
  'frontend',
  npmCmd,
  ['run', 'dev'],
  path.join(rootDir, 'frontend'),
  '\x1b[32m' // Green
);

function killChildren() {
  if (isWindows) {
    if (backendProcess.pid) {
      spawn('taskkill', ['/pid', backendProcess.pid.toString(), '/T', '/F'], { stdio: 'ignore' });
    }
    if (frontendProcess.pid) {
      spawn('taskkill', ['/pid', frontendProcess.pid.toString(), '/T', '/F'], { stdio: 'ignore' });
    }
  } else {
    try { backendProcess.kill('SIGTERM'); } catch {}
    try { frontendProcess.kill('SIGTERM'); } catch {}
  }
}

process.on('SIGINT', () => {
  console.log('\nShutting down AAGAHI development services...');
  killChildren();
  process.exit(0);
});

process.on('SIGTERM', () => {
  killChildren();
  process.exit(0);
});
