// Runs the stack delegation against the real, built @morojs/stacks package (no mocks).
// The package is an optional peer and is not installed here, so point MOROJS_STACKS_DIR at a
// built checkout of it to run this file:
//   MOROJS_STACKS_DIR="/path/to/MoroJS Stacks" npm test -- stack-real
//
// Jest cannot run a native import() of an ES module, so the test compiles stack.ts into a
// temporary folder whose node_modules links the checkout, and runs it in a child process.
import { spawnSync } from 'child_process';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import * as ts from 'typescript';

const stacksDir = process.env.MOROJS_STACKS_DIR ? resolve(process.env.MOROJS_STACKS_DIR) : '';
const available = stacksDir !== '' && existsSync(join(stacksDir, 'dist', 'cli', 'index.js'));

if (!available) {
  // eslint-disable-next-line no-console
  console.warn(
    'stack-real.test.ts skipped: set MOROJS_STACKS_DIR to a built @morojs/stacks checkout to run it.'
  );
}

const describeReal = available ? describe : describe.skip;

describeReal('stack commands against the real @morojs/stacks', () => {
  let workDir: string;

  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), 'moro-cli-stack-real-'));
    mkdirSync(join(workDir, 'node_modules', '@morojs'), { recursive: true });
    symlinkSync(stacksDir, join(workDir, 'node_modules', '@morojs', 'stacks'), 'dir');
    const source = readFileSync(join(__dirname, '../../src/commands/stack.ts'), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    writeFileSync(join(workDir, 'stack.cjs'), outputText);
    writeFileSync(
      join(workDir, 'main.cjs'),
      `const { StackCommands } = require('./stack.cjs');
new StackCommands().run(process.argv.slice(2)).then(code => { process.exitCode = code; });`
    );
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  function stack(...args: string[]) {
    const result = spawnSync(process.execPath, ['main.cjs', ...args], {
      cwd: workDir,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
    return { code: result.status, out: result.stdout, err: result.stderr };
  }

  test('stack --help prints the companion help', () => {
    const { code, out } = stack('--help');
    expect(code).toBe(0);
    expect(out).toContain('Commands:');
    expect(out).toMatch(/\bcreate\b/);
    expect(out).toMatch(/\bregistry build\b/);
  });

  test('stack list --registry bundled lists the real modules and stacks', () => {
    const { code, out } = stack('list', '--registry', 'bundled');
    expect(code).toBe(0);
    expect(out).toContain('auth');
    expect(out).toContain('billing');
    expect(out).toContain('saas');
  });

  test("the companion's usage error becomes exit code 2", () => {
    const { code, err } = stack('no-such-command');
    expect(code).toBe(2);
    expect(err).toContain('Unknown command');
  });
});
