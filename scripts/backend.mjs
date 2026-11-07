#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const child = spawn(windows ? 'mvnw.cmd' : 'sh', windows
  ? ['spring-boot:run']
  : ['./mvnw', 'spring-boot:run'], {
  cwd: fileURLToPath(new URL('../backend/', import.meta.url)),
  stdio: 'inherit',
  shell: windows,
});
child.on('error', error => {
  console.error(`Cannot start Maven wrapper: ${error.message}`);
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code ?? 1; });
