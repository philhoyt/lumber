#!/usr/bin/env node
'use strict';

/**
 * PostToolUse hook: lints the file Claude just edited.
 *
 *   - ESLint on .js/.jsx/.ts/.tsx/.mjs/.cjs/.svelte/.vue
 *   - Prettier --check on anything Prettier formats
 *   - tsc --noEmit on the whole project when a .ts/.tsx file changed and a
 *     tsconfig.json exists (errors in the edited file are listed; the rest
 *     are counted)
 *
 * Reads the hook payload as JSON on stdin. When a tool reports problems,
 * prints a PostToolUse JSON object with `additionalContext` to stdout so the
 * findings are fed back to Claude (exit 0 = non-blocking). Always exits 0 —
 * this hook surfaces findings, it never blocks. `npm run check` is the gate.
 *
 * Copied into each project by /app-setup. Uses the project's own binaries
 * under node_modules/.bin; a missing tool is skipped with a stderr note.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ESLINT_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.svelte', '.vue']);
const PRETTIER_EXTENSIONS = new Set([
  ...ESLINT_EXTENSIONS,
  '.css',
  '.scss',
  '.json',
  '.md',
  '.html',
  '.yml',
  '.yaml',
]);
const TS_EXTENSIONS = new Set(['.ts', '.tsx']);

// additionalContext is capped at 10,000 characters by Claude Code.
const MAX_CONTEXT_LENGTH = 9000;
const MAX_OTHER_TS_ERRORS = 5;

let raw = '';
let done = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});
process.stdin.on('end', finish);
// Never hang the session: if the payload is never delivered or never closed
// (seen on Windows when a shell wrapper swallows stdin), process whatever
// arrived after 1 s. unref() keeps the timer from adding latency on the
// normal path, where 'end' fires first.
process.stdin.on('error', finish);
setTimeout(finish, 1000).unref();

function finish() {
  if (done) {
    return;
  }
  done = true;
  try {
    // Strip a UTF-8 BOM some shells prepend when piping (breaks JSON.parse).
    run(raw.replace(/^﻿/, ''));
  } catch (e) {
    process.stderr.write('[app-lint] hook error: ' + e.message + '\n');
  }
  process.exit(0);
}

function emitAdditionalContext(message) {
  const context =
    message.length > MAX_CONTEXT_LENGTH
      ? message.slice(0, MAX_CONTEXT_LENGTH) + '\n… (output truncated)'
      : message;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: context,
      },
    }) + '\n',
  );
}

function run(payload) {
  const input = JSON.parse(payload);
  const filePath = input.tool_input?.file_path || input.tool_input?.path;
  if (!filePath) {
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  if (!PRETTIER_EXTENSIONS.has(ext)) {
    return;
  }
  // Skip generated, vendored, and Claude-config files.
  if (/\/(dist|build|node_modules|coverage|\.claude|pb_data|pb_migrations)\//.test(filePath)) {
    return;
  }
  if (filePath.endsWith('.min.js') || filePath.endsWith('package-lock.json')) {
    return;
  }

  const cwd = input.cwd || process.cwd();
  const findings = [];

  if (ESLINT_EXTENSIONS.has(ext)) {
    const report = runTool(cwd, 'eslint', [filePath]);
    if (report) {
      findings.push('[app-lint] ESLint problems in ' + filePath + ':\n' + report);
    }
  }

  const prettierReport = runTool(cwd, 'prettier', ['--check', filePath]);
  if (prettierReport) {
    findings.push(
      '[app-lint] Prettier would reformat ' +
        filePath +
        '. Run `npx prettier --write ' +
        shellQuote(filePath) +
        '`. Never hand-format.',
    );
  }

  if (TS_EXTENSIONS.has(ext) && fs.existsSync(path.join(cwd, 'tsconfig.json'))) {
    const report = runTool(cwd, 'tsc', ['--noEmit', '--pretty', 'false', '-p', 'tsconfig.json']);
    if (report) {
      findings.push(summarizeTsc(report, filePath, cwd));
    }
  }

  if (findings.length === 0) {
    return;
  }
  emitAdditionalContext(findings.join('\n\n') + '\n\nFix these in the file you just edited.');
}

// Runs node_modules/.bin/<tool>; returns its combined output when it exits
// non-zero, '' when it passes, and null when the tool is not installed.
function runTool(cwd, tool, args) {
  const bin = path.join(cwd, 'node_modules', '.bin', tool);
  if (!fs.existsSync(bin)) {
    process.stderr.write('[app-lint] ' + tool + ' not found — skipping (run /app-setup to install)\n');
    return null;
  }
  try {
    execFileSync(bin, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return '';
  } catch (e) {
    const report = ((e.stdout || '') + (e.stderr || '')).trim();
    if (!report) {
      process.stderr.write('[app-lint] ' + tool + ' failed: ' + e.message + '\n');
      return '';
    }
    return report;
  }
}

function summarizeTsc(report, filePath, cwd) {
  const rel = path.relative(cwd, filePath).split(path.sep).join('/');
  const lines = report.split('\n').filter((l) => /error TS\d+/.test(l));
  const mine = lines.filter((l) => l.startsWith(rel));
  const others = lines.filter((l) => !l.startsWith(rel));
  const parts = ['[app-lint] tsc reports ' + lines.length + ' error(s).'];
  if (mine.length > 0) {
    parts.push('In ' + rel + ':\n' + mine.join('\n'));
  }
  if (others.length > 0) {
    parts.push(
      'In other files (' +
        others.length +
        '):\n' +
        others.slice(0, MAX_OTHER_TS_ERRORS).join('\n') +
        (others.length > MAX_OTHER_TS_ERRORS ? '\n…' : ''),
    );
  }
  return parts.join('\n');
}

function shellQuote(s) {
  return /^[A-Za-z0-9_./-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
}
