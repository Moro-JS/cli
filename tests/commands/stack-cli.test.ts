// The command line wiring of the stack commands and the shortcuts, with StackCommands mocked.
const run = jest.fn();
const create = jest.fn();
const add = jest.fn();
const modules = jest.fn();

jest.mock('../../src/commands/stack', () => ({
  StackCommands: jest.fn().mockImplementation(() => ({ run, create, add, modules })),
}));
jest.mock('../../src/utils/update-notifier', () => ({ checkForUpdates: jest.fn() }));

import { runCLI } from '../../src/cli';

async function cli(...args: string[]): Promise<void> {
  const original = process.argv;
  process.argv = ['node', 'morojs-cli', ...args];
  try {
    await runCLI();
  } finally {
    process.argv = original;
  }
}

describe('stack commands on the command line', () => {
  let exitCode: typeof process.exitCode;

  beforeEach(() => {
    jest.clearAllMocks();
    run.mockResolvedValue(0);
    create.mockResolvedValue(0);
    add.mockResolvedValue(0);
    modules.mockResolvedValue(0);
    exitCode = process.exitCode;
  });

  afterEach(() => {
    process.exitCode = exitCode;
  });

  test('stack forwards everything after it, flags included', async () => {
    await cli('stack', 'registry', 'build', '--out', 'out', '--from', 'src');
    expect(run).toHaveBeenCalledWith(['registry', 'build', '--out', 'out', '--from', 'src']);
  });

  test('stack forwards --help instead of answering it', async () => {
    await cli('stack', '--help');
    expect(run).toHaveBeenCalledWith(['--help']);
  });

  test('stack without arguments forwards nothing', async () => {
    await cli('stack');
    expect(run).toHaveBeenCalledWith([]);
  });

  test("the companion's exit code becomes the exit code", async () => {
    run.mockResolvedValue(2);
    await cli('stack', 'doctor');
    expect(process.exitCode).toBe(2);
  });

  test('there are no stack subcommands of its own: names go to the companion to answer', async () => {
    await cli('stack', 'eject', 'saas');
    await cli('stack', 'describe', 'saas');
    expect(run).toHaveBeenNthCalledWith(1, ['eject', 'saas']);
    expect(run).toHaveBeenNthCalledWith(2, ['describe', 'saas']);
  });

  test('init --stack creates a project from a stack', async () => {
    await cli(
      'init',
      'my-app',
      '--stack',
      'saas',
      '--database',
      'postgres',
      '--modules',
      'auth',
      '--pm',
      'pnpm',
      '--registry',
      'bundled',
      '--no-install',
      '--link',
      '--link-moro',
      '../moro',
      '--link-client',
      '../client'
    );
    expect(create).toHaveBeenCalledWith('my-app', {
      stack: 'saas',
      database: 'postgres',
      modules: 'auth',
      packageManager: 'pnpm',
      registry: 'bundled',
      install: false,
      link: true,
      linkMoro: '../moro',
      linkClient: '../client',
    });
  });

  test('init --stack leaves unset options out and treats --skip-install as --no-install', async () => {
    await cli('init', 'my-app', '--stack', 'api', '--skip-install');
    expect(create).toHaveBeenCalledWith(
      'my-app',
      expect.objectContaining({ stack: 'api', install: false, database: undefined })
    );
  });

  test('add forwards the modules', async () => {
    await cli('add', 'auth', 'billing', '--registry', 'bundled', '--force');
    expect(add).toHaveBeenCalledWith(
      ['auth', 'billing'],
      expect.objectContaining({ registry: 'bundled', force: true })
    );
  });

  test('add --replace reaches the companion', async () => {
    await cli('add', 'mail-resend', '--replace');
    expect(add).toHaveBeenCalledWith(['mail-resend'], expect.objectContaining({ replace: true }));
  });

  test('modules lists through the companion', async () => {
    await cli('modules', '--registry', 'bundled');
    expect(modules).toHaveBeenCalledWith(expect.objectContaining({ registry: 'bundled' }));
  });
});
