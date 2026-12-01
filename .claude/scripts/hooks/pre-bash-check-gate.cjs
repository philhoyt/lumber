#!/usr/bin/env node
'use strict';

/**
 * PreToolUse hook: runs the project's `check` script before any `git commit`.
 *
 * The contract every web app exposes (written by /app-setup) is a package.json
 * `check` script that chains typecheck, lint, format:check, and test. This
 * hook runs it (`npm run check`, or the pnpm/yarn/bun equivalent) when the Bash command about
 * to execute contains a `git commit`, and blocks the commit (exit 2, reason on
 * stderr) when it fails. The failing tool's output is in the reason, so Claude
 * fixes the cause rather than retrying.
 *
 * Fails open: no `check` script, no package manager, a hook error, or a payload
 * that never arrives within 1 s all allow the command with a stderr note. Set
 * APP_SKIP_CHECK_GATE=1 to skip it for one command (say why in the commit).
 *
 * Register it with a `timeout` of at least 600 in .claude/settings.json: a
 * test suite can take minutes, and Claude Code kills a hook at 60 s by default.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MAX_REASON_LENGTH = 6000;

let raw = '';
let done = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});
process.stdin.on('end', finish);
process.stdin.on('error', finish);
setTimeout(finish, 1000).unref();

function finish() {
  if (done) {
    return;
  }
  done = true;
  let verdict = null;
  try {
    verdict = run(raw.replace(/^﻿/, ''));
  } catch (e) {
    process.stderr.write('[app-check-gate] hook error: ' + e.message + '\n');
    process.exit(0);
  }
  if (verdict) {
    process.stderr.write('[app-check-gate] BLOCKED: ' + verdict + '\n');
    process.exit(2);
  }
  process.exit(0);
}

function run(payload) {
  if (!payload.trim()) {
    return null;
  }
  const input = JSON.parse(payload);
  const command = input.tool_input?.command;
  if (!command || !isGitCommit(command)) {
    return null;
  }
  if (process.env.APP_SKIP_CHECK_GATE === '1') {
    process.stderr.write('[app-check-gate] skipped: APP_SKIP_CHECK_GATE=1\n');
    return null;
  }

  const cwd = input.cwd || process.cwd();
  const scripts = readScripts(cwd);
  if (!scripts) {
    process.stderr.write('[app-check-gate] no package.json here — not gating\n');
    return null;
  }
  if (!scripts.check) {
    process.stderr.write('[app-check-gate] package.json has no "check" script — run /app-setup to add the contract\n');
    return null;
  }

  const pm = packageManager(cwd);
  const result = spawnSync(pm, ['run', 'check'], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
  });
  if (result.error) {
    process.stderr.write('[app-check-gate] could not run ' + pm + ': ' + result.error.message + '\n');
    return null;
  }
  if (result.status === 0) {
    process.stderr.write('[app-check-gate] ' + pm + ' run check passed\n');
    return null;
  }

  const output = ((result.stdout || '') + '\n' + (result.stderr || '')).trim();
  const tail = output.length > MAX_REASON_LENGTH ? '…\n' + output.slice(-MAX_REASON_LENGTH) : output;
  return (
    '`' +
    pm +
    ' run check` failed (exit ' +
    result.status +
    '). Fix the cause, then commit again. Output:\n' +
    tail
  );
}

// True when any simple command in the shell line is `git commit`.
function isGitCommit(command) {
  return command
    .split(/&&|\|\||;|\n|\|/)
    .map((s) => s.trim())
    .some((s) => /^git(\s+-[^\s]+(\s+\S+)?)*\s+commit\b/.test(s));
}

function readScripts(cwd) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
    return pkg.scripts || {};
  } catch {
    return null;
  }
}

function packageManager(cwd) {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) {
    return 'pnpm';
  }
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) {
    return 'yarn';
  }
  if (fs.existsSync(path.join(cwd, 'bun.lockb')) || fs.existsSync(path.join(cwd, 'bun.lock'))) {
    return 'bun';
  }
  return 'npm';
}
