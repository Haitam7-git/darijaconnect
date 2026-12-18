#!/usr/bin/env node
// Checks the development environment and the initial behaviour of the workspace.
//
//   npm run check            tools, repo and .env, PostgreSQL + pgvector, API smoke test
//   npm run check:full       the same, plus lint, unit tests, e2e tests and builds
//
// Flags: --skip-db (no Docker/PostgreSQL checks)  --start-db (start the database if it is down)
//        --persist (restarts the local darijaconnect-postgres container and creates then drops a
//                   temporary table: only for an isolated LOCAL development database)
//        --build (force an API rebuild)  --full  --verbose
//
// Exit code: 0 when nothing failed (warnings are allowed), 1 otherwise.
// Works the same in Git Bash, PowerShell, Linux and macOS. No dependency beyond Node itself.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const flags = new Set(process.argv.slice(2));
const verbose = flags.has('--verbose');
const isWindows = process.platform === 'win32';
const DB_CONTAINER = 'darijaconnect-postgres';
const COMPOSE = ['compose', '--env-file', '.env', '-f', 'infra/docker-compose.yml'];

// ---------------------------------------------------------------- reporting
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : text);
const counts = { ok: 0, fail: 0, warn: 0, skip: 0 };
const hints = [];
let dockerReady = false;

const section = (title) => console.log(`\n${paint('1', title)}`);
const ok = (message) => (counts.ok++, console.log(`  ${paint('32', '[ OK ]')} ${message}`));
const skip = (message) => (counts.skip++, console.log(`  ${paint('90', '[SKIP]')} ${message}`));
const info = (message) => console.log(`  ${paint('36', '[INFO]')} ${message}`);
const warn = (message, hint) => {
  counts.warn++;
  console.log(`  ${paint('33', '[WARN]')} ${message}`);
  if (hint) console.log(`         -> ${hint}`);
};
const fail = (message, hint, detail) => {
  counts.fail++;
  console.log(`  ${paint('31', '[FAIL]')} ${message}`);
  if (hint) {
    console.log(`         -> ${hint}`);
    hints.push(hint);
  }
  if (detail) console.log(indent(verbose ? detail : lastLines(detail, 6)));
};
const check = (condition, label, hint, detail) => {
  if (condition) ok(label);
  else fail(label, hint, detail);
  return Boolean(condition);
};

function lastLines(text, count) {
  return text.split('\n').filter(Boolean).slice(-count).join('\n');
}
function indent(text) {
  return text
    .split('\n')
    .map((line) => `         | ${line}`)
    .join('\n');
}

// ---------------------------------------------------------------- helpers
function run(command, args = [], options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: options.timeout ?? 60_000,
    // npm/npx are .cmd shims on Windows and need a shell.
    shell: isWindows && (command === 'npm' || command === 'npx'),
    env: { ...process.env, ...options.env },
  });
  return {
    code: result.status ?? (result.error ? 127 : 1),
    out: (result.stdout ?? '').trim(),
    err: (result.stderr ?? '').trim(),
    missing: result.error?.code === 'ENOENT',
  };
}

function parseEnvFile(path) {
  const values = {};
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

function newestMtime(directory) {
  let newest = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    newest = Math.max(newest, entry.isDirectory() ? newestMtime(path) : statSync(path).mtimeMs);
  }
  return newest;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function atLeast(version, minimum) {
  const a = version.split('.').map(Number);
  const b = minimum.split('.').map(Number);
  for (let i = 0; i < b.length; i++) {
    if ((a[i] ?? 0) !== b[i]) return (a[i] ?? 0) > b[i];
  }
  return true;
}

// <node-range>
const NODE_RANGE = '^22.22.3 || ^24.15.0 || >=26.0.0';
function satisfiesNodeEngines(version) {
  const major = Number(version.split('.')[0]);
  if (major === 22) return atLeast(version, '22.22.3');
  if (major === 24) return atLeast(version, '24.15.0');
  return major >= 26;
}
// </node-range>

// ---------------------------------------------------------------- 1. tools
function checkTools() {
  section('1. Tools');

  const nodeVersion = process.versions.node;
  check(
    satisfiesNodeEngines(nodeVersion),
    `Node.js ${nodeVersion} (required ${NODE_RANGE}, imposed by Angular 22)`,
    'Install the current Node.js LTS from https://nodejs.org (or: winget install OpenJS.NodeJS.LTS), then reopen the terminal and check: node -v',
  );
  const nvmrc = existsSync(join(root, '.nvmrc'))
    ? readFileSync(join(root, '.nvmrc'), 'utf8').trim()
    : '';
  if (nvmrc && nodeVersion.split('.')[0] !== nvmrc.replace(/^v/, '').split('.')[0]) {
    warn(`Node major differs from .nvmrc (${nvmrc}); CI uses ${nvmrc}`);
  }

  const npm = run('npm', ['--version']);
  check(
    npm.code === 0 && atLeast(npm.out, '10'),
    `npm ${npm.out || '?'} (required >= 10)`,
    'Update npm: npm install -g npm@latest',
  );

  const git = run('git', ['--version']);
  check(git.code === 0, git.out || 'git', 'Install Git: https://git-scm.com');

  if (flags.has('--skip-db')) {
    skip('Docker checks (--skip-db)');
  } else {
    const docker = run('docker', ['--version']);
    if (docker.missing || docker.code !== 0) {
      fail(
        'Docker CLI not found',
        'Install Docker Desktop: https://www.docker.com/products/docker-desktop',
      );
    } else {
      ok(docker.out);
      const compose = run('docker', ['compose', 'version']);
      check(
        compose.code === 0,
        compose.out || 'docker compose',
        'Docker Compose v2 is required (bundled with Docker Desktop)',
      );
      const engine = run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 25_000 });
      dockerReady = engine.code === 0 && engine.out !== '';
      check(
        dockerReady,
        engine.code === 0
          ? `Docker engine running (server ${engine.out})`
          : 'Docker engine not reachable',
        'Start Docker Desktop and wait until it says "Engine running", then retry',
        engine.err,
      );
    }
  }

  const gh = run('gh', ['--version']);
  if (gh.missing) {
    warn(
      'GitHub CLI (gh) not installed (optional)',
      'MSYS2: pacman -S mingw-w64-ucrt-x86_64-github-cli | Windows: winget install --id GitHub.cli',
    );
  } else {
    ok(gh.out.split('\n')[0]);
    const auth = run('gh', ['auth', 'status']);
    if (auth.code === 0) ok('gh authenticated');
    else warn('gh is not authenticated (optional)', 'Run: gh auth login');
  }
}

// ---------------------------------------------------------------- 2. repository and configuration
function checkRepository(env) {
  section('2. Repository and configuration');

  check(
    existsSync(join(root, 'node_modules')),
    'Dependencies installed (node_modules)',
    'Run: npm install',
  );

  const nestedLockfiles = ['apps', 'packages']
    .flatMap((dir) =>
      existsSync(join(root, dir))
        ? readdirSync(join(root, dir)).map((name) => join(root, dir, name, 'package-lock.json'))
        : [],
    )
    .filter((path) => existsSync(path));
  check(
    existsSync(join(root, 'package-lock.json')) && nestedLockfiles.length === 0,
    'Single package-lock.json at the repository root',
    'Delete nested lockfiles and run npm install from the root',
    nestedLockfiles.join('\n'),
  );

  const toplevel = run('git', ['rev-parse', '--show-toplevel']);
  if (toplevel.code !== 0) {
    warn('Not inside a Git repository', 'Run: git init -b main');
  } else {
    const sameRoot = resolve(toplevel.out).toLowerCase() === resolve(root).toLowerCase();
    check(
      sameRoot,
      `Git repository root is the project root`,
      `The Git root is ${toplevel.out}, not ${root}. A .git folder at the wrong level (for example in a parent folder) must be fixed before committing`,
    );

    if (existsSync(join(root, '.env'))) {
      check(
        run('git', ['check-ignore', '-q', '.env']).code === 0,
        '.env is ignored by Git',
        'Add ".env" to .gitignore',
      );
      check(
        run('git', ['ls-files', '--error-unmatch', '.env']).code !== 0,
        '.env is not tracked by Git',
        'Run: git rm --cached .env',
      );
    }

    const branch = run('git', ['branch', '--show-current']).out;
    if (/^(main|develop|(feature|fix|docs)\/.+)$/.test(branch)) {
      ok(`Git branch: ${branch}`);
      if (
        /^feature\//.test(branch) &&
        !/^feature\/(bilal-angular|haitam-nestjs|haitam-rag)-/.test(branch)
      ) {
        warn(
          'Branch name differs from the L1 convention (feature/bilal-angular-*, feature/haitam-nestjs-*, feature/haitam-rag-*)',
        );
      }
    } else {
      warn(
        `Unusual branch name: "${branch || 'detached HEAD'}"`,
        'Expected main, develop, feature/*, fix/* or docs/*',
      );
    }

    const origin = run('git', ['remote', 'get-url', 'origin']);
    if (origin.code === 0) ok(`Remote origin: ${origin.out}`);
    else
      warn(
        'No remote "origin" configured',
        'git remote add origin https://github.com/<user>/darijaconnect.git',
      );
  }

  if (!existsSync(join(root, '.env'))) {
    fail('.env not found', 'Run: npm run setup:env');
    return;
  }
  ok('.env present');

  const missingKeys = [
    'POSTGRES_DB',
    'POSTGRES_USER',
    'POSTGRES_PASSWORD',
    'API_PORT',
    'FRONTEND_URL',
  ].filter((key) => !env[key]);
  check(
    missingKeys.length === 0,
    'Required variables set (POSTGRES_*, API_PORT, FRONTEND_URL)',
    'Compare with .env.example',
    missingKeys.join(', '),
  );
  check(
    !!env.POSTGRES_PASSWORD &&
      env.POSTGRES_PASSWORD !== 'CHANGE_ME' &&
      !(env.DATABASE_URL ?? '').includes('CHANGE_ME'),
    'No CHANGE_ME placeholder left in POSTGRES_PASSWORD / DATABASE_URL',
    'Replace CHANGE_ME (or delete .env and run: npm run setup:env)',
  );

  const pending = ['LLM_PROVIDER', 'LLM_API_KEY', 'EMBEDDING_MODEL', 'EMBEDDING_DIMENSION'].filter(
    (key) => !env[key],
  );
  if (pending.length > 0) info(`Pending team decisions (empty, expected): ${pending.join(', ')}`);
}

// ---------------------------------------------------------------- 3. PostgreSQL + pgvector
function psql(env, sql) {
  return run('docker', [
    'exec',
    DB_CONTAINER,
    'psql',
    '-U',
    env.POSTGRES_USER,
    '-d',
    env.POSTGRES_DB,
    '-tA',
    '-c',
    sql,
  ]);
}

async function waitHealthy(seconds) {
  for (let i = 0; i < seconds / 2; i++) {
    const state = run('docker', ['inspect', '-f', '{{.State.Health.Status}}', DB_CONTAINER]);
    if (state.out === 'healthy') return true;
    await sleep(2000);
  }
  return false;
}

async function checkDatabase(env) {
  section('3. PostgreSQL + pgvector');
  if (flags.has('--skip-db')) return skip('PostgreSQL checks (--skip-db)');
  if (!dockerReady)
    return skip('Docker engine not available (see section 1): database not checked');
  if (!env.POSTGRES_USER || !env.POSTGRES_DB || !env.POSTGRES_PASSWORD) {
    return skip('Cannot check the database without a valid .env');
  }

  let state = run('docker', ['inspect', '-f', '{{.State.Status}}', DB_CONTAINER]);
  if (state.code !== 0 || state.out !== 'running') {
    if (flags.has('--start-db')) {
      info('Starting PostgreSQL (--start-db)...');
      const up = run('docker', [...COMPOSE, 'up', '-d'], { timeout: 300_000 });
      if (up.code !== 0)
        return fail('docker compose up failed', 'Check Docker Desktop and the .env file', up.err);
      state = run('docker', ['inspect', '-f', '{{.State.Status}}', DB_CONTAINER]);
    }
  }
  if (
    !check(
      state.out === 'running',
      `Container ${DB_CONTAINER} is running`,
      'Run: npm run db:up   (or re-run this check with --start-db)',
      state.err,
    )
  )
    return;

  const healthy = await waitHealthy(60);
  if (!check(healthy, 'Healthcheck reports "healthy"', 'Inspect: npm run db:logs')) return;

  const ready = run('docker', [
    'exec',
    DB_CONTAINER,
    'pg_isready',
    '-U',
    env.POSTGRES_USER,
    '-d',
    env.POSTGRES_DB,
  ]);
  check(ready.code === 0, `pg_isready: ${ready.out || ready.err}`, 'Inspect: npm run db:logs');

  const version = psql(env, "SELECT extversion FROM pg_extension WHERE extname = 'vector'");
  check(
    version.code === 0 && version.out !== '',
    version.out
      ? `pgvector extension enabled (version ${version.out})`
      : 'pgvector extension not enabled',
    'On an existing volume run: CREATE EXTENSION IF NOT EXISTS vector;  (init scripts only run on an empty volume)',
    version.err,
  );

  const distance = psql(env, "SELECT '[1,2,3]'::vector <-> '[1,2,4]'::vector");
  check(
    distance.code === 0 && Number(distance.out) === 1,
    `Vector distance operator works (got ${distance.out || 'error'}, expected 1)`,
    'pgvector is not usable',
    distance.err,
  );

  if (flags.has('--persist')) {
    warn(
      `--persist restarts the container ${DB_CONTAINER} and creates then drops a temporary table`,
      'Use it only on an isolated local development database, never while someone else is using it',
    );
    psql(
      env,
      "CREATE TABLE IF NOT EXISTS _check_persistence(v text); DELETE FROM _check_persistence; INSERT INTO _check_persistence VALUES ('still-here')",
    );
    run('docker', ['restart', DB_CONTAINER], { timeout: 120_000 });
    const back = await waitHealthy(60);
    const value = back ? psql(env, 'SELECT v FROM _check_persistence') : { out: '' };
    if (back) psql(env, 'DROP TABLE IF EXISTS _check_persistence');
    check(
      value.out === 'still-here',
      'Data survives a container restart',
      'Volume darijaconnect_pgdata is not persisting data',
    );
  } else {
    skip('Persistence check (add --persist)');
  }
}

// ---------------------------------------------------------------- 4. API smoke test
async function waitForApi(base, child, seconds) {
  for (let i = 0; i < seconds * 4; i++) {
    if (child.exitCode !== null) return false;
    try {
      const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) });
      if (response.status === 200) return true;
    } catch {
      /* not ready yet */
    }
    await sleep(250);
  }
  return false;
}

async function checkApi(env) {
  section('4. API smoke test (NestJS)');

  const entry = join(root, 'apps', 'api', 'dist', 'main.js');
  const stale =
    !existsSync(entry) || statSync(entry).mtimeMs < newestMtime(join(root, 'apps', 'api', 'src'));
  if (flags.has('--build') || stale) {
    info('Building the API (npm run build:api)...');
    const build = run('npm', ['run', 'build:api'], { timeout: 240_000 });
    if (
      !check(
        build.code === 0 && existsSync(entry),
        'API build',
        'Fix the TypeScript errors shown above, then retry',
        `${build.out}\n${build.err}`,
      )
    )
      return;
  } else {
    ok('API build is up to date (apps/api/dist)');
  }

  const port = await freePort();
  const base = `http://127.0.0.1:${port}/api/v1`;
  const logs = [];
  const child = spawn(process.execPath, [entry], {
    cwd: root,
    env: { ...process.env, API_PORT: String(port), NODE_ENV: 'development' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => logs.push(String(chunk)));
  child.stderr.on('data', (chunk) => logs.push(String(chunk)));

  try {
    const up = await waitForApi(base, child, 30);
    if (
      !check(
        up,
        `API starts and answers on a free port (${port})`,
        'Look at the error below (invalid .env value, missing dependency...)',
        logs.join('').replace(/\u001b\[[0-9;]*m/g, ''),
      )
    )
      return;

    const get = async (path, headers = {}) => {
      const response = await fetch(`${base}${path}`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });
      return { response, text: await response.text() };
    };

    const health = await get('/health');
    let body = {};
    try {
      body = JSON.parse(health.text);
    } catch {
      /* reported below */
    }
    check(
      health.response.status === 200 && body.status === 'ok',
      'GET /api/v1/health -> 200 {"status":"ok"}',
      'Health endpoint broken',
    );
    check(
      JSON.stringify(Object.keys(body).sort()) ===
        JSON.stringify(['service', 'status', 'timestamp', 'uptimeSeconds']),
      'Health body exposes only status, service, uptimeSeconds, timestamp',
      'The health endpoint must not expose internal data',
      health.text,
    );
    check(
      !env.POSTGRES_PASSWORD || !health.text.includes(env.POSTGRES_PASSWORD),
      'Health body contains no secret',
      'A secret leaks through /health',
    );
    check(
      !!health.response.headers.get('x-request-id'),
      'x-request-id header generated',
      'Request ID middleware missing',
    );
    check(
      health.response.headers.get('x-powered-by') === null,
      'x-powered-by header hidden',
      'Framework banner is exposed',
    );

    const echoed = await get('/health', { 'x-request-id': 'check-env-12345' });
    check(
      echoed.response.headers.get('x-request-id') === 'check-env-12345',
      'Valid client x-request-id is echoed',
      'Correlation ID not propagated',
    );
    const replaced = await get('/health', { 'x-request-id': 'x' });
    check(
      replaced.response.headers.get('x-request-id') !== 'x',
      'Unsafe client x-request-id is replaced',
      'Correlation ID accepts unsafe values',
    );

    const frontend = env.FRONTEND_URL || 'http://localhost:4200';
    const allowed = await get('/health', { Origin: frontend });
    check(
      allowed.response.headers.get('access-control-allow-origin') === frontend,
      `CORS allows the frontend (${frontend})`,
      'Check FRONTEND_URL and enableCors',
    );
    const foreign = await get('/health', { Origin: 'http://evil.example' });
    check(
      foreign.response.headers.get('access-control-allow-origin') !== 'http://evil.example',
      'CORS rejects a foreign origin',
      'CORS is too permissive',
    );

    const docs = await get('/docs');
    check(
      docs.response.status === 200,
      'Swagger UI served at /api/v1/docs',
      'Swagger setup broken',
    );
    const openapi = await get('/docs-json');
    let paths = {};
    try {
      paths = JSON.parse(openapi.text).paths ?? {};
    } catch {
      /* reported below */
    }
    check(
      '/api/v1/health' in paths,
      'OpenAPI document lists /api/v1/health',
      'OpenAPI document incomplete',
    );

    const missing = await get('/does-not-exist');
    let error = {};
    try {
      error = JSON.parse(missing.text);
    } catch {
      /* reported below */
    }
    check(
      missing.response.status === 404 &&
        error.code === 'NOT_FOUND' &&
        !!error.requestId &&
        typeof error.message === 'string' &&
        Object.keys(error).length === 3,
      'Unknown route -> 404 {requestId, code, message} (L2 error contract)',
      'Exception filter does not follow the L2 error contract',
      missing.text,
    );

    await sleep(300); // let the child process flush its access log
    const accessLog = logs.join('').replace(/\u001b\[[0-9;]*m/g, '');
    check(
      /\[[^\]]+\] GET \/api\/v1\/health 200 \d+\.\dms/.test(accessLog),
      'Access log has method, route, status, latency and request id (L2 3.4)',
      'Request logger missing',
    );
    check(
      /\[[^\]]+\] GET \(unmatched\) 404 /.test(accessLog) && !accessLog.includes('does-not-exist'),
      'Access log hides the path of unmatched requests (no URL content in logs)',
      'The request logger must log the route pattern, never the requested URL',
    );
  } finally {
    child.kill();
  }
}

// ---------------------------------------------------------------- 5. full verification
function checkFull() {
  section('5. Lint, tests and builds');
  if (!flags.has('--full')) return skip('Add --full to run lint, unit tests, e2e tests and builds');

  const steps = [
    ['Lint (api + web)', ['run', 'lint'], 240_000],
    ['Unit tests (api + web)', ['test'], 480_000],
    ['API e2e tests', ['run', 'test:e2e'], 240_000],
    ['Build (api + web)', ['run', 'build'], 600_000],
  ];
  for (const [label, args, timeout] of steps) {
    const result = run('npm', args, { timeout });
    check(
      result.code === 0,
      label,
      `Run \`npm ${args.join(' ')}\` to see the details`,
      `${result.out}\n${result.err}`,
    );
  }
}

// ---------------------------------------------------------------- main
console.log(paint('1', 'DarijaConnect - environment and smoke check'));
console.log(`Project root: ${root}`);

const envFile = parseEnvFile(join(root, '.env'));
checkTools();
checkRepository(envFile);
await checkDatabase(envFile);
await checkApi(envFile);
checkFull();

console.log(
  `\n${paint('1', 'Summary')}: ${counts.ok} ok, ${counts.fail} failed, ${counts.warn} warning(s), ${counts.skip} skipped`,
);
if (counts.fail > 0) {
  console.log(
    paint(
      '31',
      'Result: FAILED. Fix the [FAIL] items above (hints start with "->"), then re-run: npm run check',
    ),
  );
  process.exit(1);
}
console.log(paint('32', 'Result: environment OK.'));
