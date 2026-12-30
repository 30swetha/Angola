import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import process from 'process';

console.log('================================================================');
console.log(' Starting Unitel Unified Credit Portal + Auth & ML Backend ');
console.log('----------------------------------------------------------------');
console.log(' 1. FastAPI Auth & ML Service -> http://127.0.0.1:8000');
console.log(' 2. Unified Web Portal (Vite) -> http://localhost:5173');
console.log(' 3. PostgreSQL Users + RBAC   -> Enforce roles server & UI side');
console.log('================================================================\n');

const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';
const venvPython = path.resolve(
  process.cwd(),
  isWin ? '.venv/Scripts/python.exe' : '.venv/bin/python'
);
const pythonExe =
  process.env.PYTHON_PATH ||
  (fs.existsSync(venvPython) ? venvPython : isWin ? 'python' : 'python3');

// 1. Spawn Python FastAPI Auth + ML Service on port 8000
console.log('[ML/Auth] Spawning FastAPI backend on port 8000...');
const mlProc = spawn(pythonExe, ['-m', 'uvicorn', 'ml.main:app', '--host', '127.0.0.1', '--port', '8000'], {
  shell: true,
  env: { ...process.env },
});

mlProc.stdout?.on('data', (data) => {
  const lines = data.toString().split('\n');
  for (const line of lines) {
    if (line.trim()) {
      console.log('\x1b[35m[Backend 8000]\x1b[0m ' + line.trimEnd());
    }
  }
});

mlProc.stderr?.on('data', (data) => {
  const lines = data.toString().split('\n');
  for (const line of lines) {
    if (line.trim()) {
      console.log('\x1b[35m[Backend 8000]\x1b[0m ' + line.trimEnd());
    }
  }
});

// 2. Spawn Unified Single Portal on Port 5173
console.log('[Vite] Spawning Unified Portal on http://localhost:5173...');
const portalProc = spawn(npxCmd, ['vite', '--port', '5173', '--strictPort'], {
  shell: true,
  env: { ...process.env, PORT: '5173' },
});

portalProc.stdout?.on('data', (data) => {
  const lines = data.toString().split('\n');
  for (const line of lines) {
    if (line.trim()) {
      console.log('\x1b[33m[Portal 5173]\x1b[0m ' + line.trimEnd());
    }
  }
});

portalProc.stderr?.on('data', (data) => {
  const lines = data.toString().split('\n');
  for (const line of lines) {
    if (line.trim()) {
      console.error('\x1b[31m[Portal 5173 ERR]\x1b[0m ' + line.trimEnd());
    }
  }
});

function cleanup() {
  console.log('\nShutting down Unitel Unified Portal and Auth/ML backend...');
  try {
    mlProc.kill();
  } catch {}
  try {
    portalProc.kill();
  } catch {}
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);
