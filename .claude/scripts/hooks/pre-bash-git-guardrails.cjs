#!/usr/bin/env node
'use strict';

/**
 * PreToolUse hook: blocks git commands that violate the app-code-style skill's git rules
 * before they execute.
 *
 * Blocked:
 *   - force-push to main/master (explicit ref, or implied by current branch)
 *   - --no-verify on commit/push (skipping hooks)
 *   - git reset --hard
 *   - git clean -f / -fd
 *   - git branch -D
 *   - git checkout . / git checkout -- . / git restore . (discards all changes;
 *     git restore --staged is allowed)
 *   - git add -A / git add --all / git add .
 *
 * Normal pushes and force-pushes to feature branches are allowed. Exit 2 +
 * stderr blocks the call and shows Claude the reason; exit 0 allows it.
 *
 * Fails open: a hook error, or a payload that never arrives within 1 s,
 * allows the command rather than freezing the session.
 */

const { execFileSync } = require('child_process');

let raw = '';
let done = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { raw += chunk; });
process.stdin.on('end', finish);
// Never hang the session: if the payload is never delivered or never closed
// (seen on Windows when a shell wrapper swallows stdin), judge whatever
// arrived after 1 s. With no payload there is no command to judge, so the
// hook fails open and allows the call — a frozen session is worse than one
// unguarded command. unref() keeps the timer off the normal path.
process.stdin.on('error', finish);
setTimeout(finish, 1000).unref();

function finish() {
    if (done) return;
    done = true;
    let verdict = null;
    try {
        // Strip a UTF-8 BOM some shells prepend when piping (breaks JSON.parse).
        verdict = run(raw.replace(/^\uFEFF/, ''));
    } catch (e) {
        // Hook errors must never block Claude's work.
        process.stderr.write('[app-git-guardrails] hook error: ' + e.message + '\n');
        process.exit(0);
    }
    if (verdict) {
        process.stderr.write('[app-git-guardrails] BLOCKED: ' + verdict + '\n');
        process.exit(2);
    }
    process.exit(0);
}

function run(raw) {
    const input = JSON.parse(raw);
    const command = input.tool_input?.command;
    if (!command || !command.includes('git')) return null;

    // Check each git invocation separately so `echo "git push"` or a git
    // subcommand buried in a non-git pipeline can't false-positive.
    for (const segment of splitSegments(command)) {
        const words = tokenize(segment);
        if (words[0] !== 'git') continue;
        const reason = checkGitCommand(words, input.cwd);
        if (reason) return reason + ' (rule: app-code-style skill, Commits and branches)';
    }
    return null;
}

// Split a shell command into simple-command segments on unquoted
// && || ; | and newlines. Quote-aware but intentionally simple: no
// subshell/heredoc parsing — a segment that still starts with `git` after
// splitting is one we can judge.
function splitSegments(command) {
    const segments = [];
    let current = '';
    let quote = null;
    for (let i = 0; i < command.length; i++) {
        const ch = command[i];
        if (quote) {
            current += ch;
            if (ch === quote && command[i - 1] !== '\\') quote = null;
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            current += ch;
        } else if (ch === '&' || ch === '|' || ch === ';' || ch === '\n') {
            segments.push(current);
            current = '';
            if ((ch === '&' || ch === '|') && command[i + 1] === ch) i++;
        } else {
            current += ch;
        }
    }
    segments.push(current);
    return segments.map(s => s.trim()).filter(Boolean);
}

// First-pass word split; strips leading VAR=value assignments and quotes.
function tokenize(segment) {
    return segment
        .split(/\s+/)
        .filter(w => w && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w))
        .map(w => w.replace(/^["']|["']$/g, ''));
}

function checkGitCommand(words, cwd) {
    const args = words.slice(1);
    // Skip global options (e.g. `git -C dir push`) to find the subcommand.
    let i = 0;
    while (i < args.length && args[i].startsWith('-')) {
        if (args[i] === '-C' || args[i] === '-c') i++; // option takes a value
        i++;
    }
    const sub = args[i];
    const rest = args.slice(i + 1);

    if (rest.includes('--no-verify') || (sub === 'commit' && rest.includes('-n'))) {
        return 'skipping hooks with --no-verify is not allowed unless the user explicitly asks for it';
    }

    switch (sub) {
        case 'push': {
            const forced = rest.includes('--force') || rest.includes('-f')
                || rest.some(a => a.startsWith('--force-with-lease'))
                || rest.some(a => /^\+\S/.test(a));
            if (!forced) return null;
            const refs = rest.filter(a => !a.startsWith('-')).slice(1); // drop the remote
            const names = refs.map(r => r.replace(/^\+/, '').split(':').pop());
            const targets = names.length > 0 ? names : [currentBranch(cwd)];
            if (targets.some(t => t === 'main' || t === 'master')) {
                return 'force-pushing to main/master is never allowed';
            }
            return null;
        }
        case 'reset':
            if (rest.includes('--hard')) {
                return 'git reset --hard discards uncommitted work — use git stash, or ask the user';
            }
            return null;
        case 'clean':
            if (rest.some(a => /^-[a-zA-Z]*f/.test(a)) || rest.includes('--force')) {
                return 'git clean -f deletes untracked files irreversibly — list them with git clean -n and ask the user';
            }
            return null;
        case 'branch':
            if (rest.includes('-D')) {
                return 'git branch -D discards unmerged commits — use -d, which fails safely if unmerged';
            }
            return null;
        case 'checkout':
        case 'restore': {
            if (sub === 'restore' && rest.includes('--staged')) return null;
            if (rest.includes('.')) {
                return 'git ' + sub + ' . discards all working-tree changes — restore specific files by name, or ask the user';
            }
            return null;
        }
        case 'add':
            if (rest.includes('-A') || rest.includes('--all') || rest.includes('.')) {
                return 'stage specific files by name (or git add -u) — never git add -A / git add .';
            }
            return null;
        default:
            return null;
    }
}

function currentBranch(cwd) {
    try {
        return execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], {
            cwd: cwd || process.cwd(),
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return ''; // detached HEAD or not a repo — nothing to compare against
    }
}
