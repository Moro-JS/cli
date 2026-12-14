// Stack commands: delegation to @morojs/stacks, with the companion module mocked.
import { StackCommands } from '../../src/commands/stack';

function fakeStacks(exitCode = 0) {
  const run = jest.fn().mockResolvedValue(exitCode);
  const load = jest.fn().mockResolvedValue({ run });
  return { run, load, commands: new StackCommands(load) };
}

// Tells the companion which command line to show in its usage and hints.
const PROGRAM = { programName: 'morojs-cli stack' };

describe('StackCommands', () => {
  test('run forwards every argument verbatim and returns the exit code', async () => {
    const { run, load, commands } = fakeStacks(3);
    const argv = ['registry', 'build', '--out', 'dist/registry', '--from', '.'];

    await expect(commands.run(argv)).resolves.toBe(3);

    expect(load).toHaveBeenCalledWith('@morojs/stacks/cli');
    expect(run).toHaveBeenCalledWith(argv, PROGRAM);
  });

  test('run with no arguments hands the companion an empty argv (its help)', async () => {
    const { run, commands } = fakeStacks();
    await commands.run([]);
    expect(run).toHaveBeenCalledWith([], PROGRAM);
  });

  test('runs through npx with the same arguments when the package is not installed', async () => {
    const npx = jest.fn().mockResolvedValue(4);
    const commands = new StackCommands(jest.fn().mockRejectedValue(new Error('not found')), npx);
    await expect(commands.run(['create', 'my-app', '--stack', 'saas'])).resolves.toBe(4);
    expect(npx).toHaveBeenCalledWith(['create', 'my-app', '--stack', 'saas']);
  });

  test('an installed package is used directly, never npx', async () => {
    const run = jest.fn().mockResolvedValue(0);
    const npx = jest.fn();
    await new StackCommands(jest.fn().mockResolvedValue({ run }), npx).run(['list']);
    expect(npx).not.toHaveBeenCalled();
  });

  test('says how to install the package when it is missing and npx cannot run', async () => {
    const commands = new StackCommands(
      jest.fn().mockRejectedValue(new Error('not found')),
      jest.fn().mockRejectedValue(new Error('spawn npx ENOENT'))
    );
    await expect(commands.run(['list'])).rejects.toThrow(/npm install .*@morojs\/stacks/);
  });

  describe('create (init --stack)', () => {
    test('passes only the options that were given', async () => {
      const { run, commands } = fakeStacks();
      await commands.create('my-app', { stack: 'saas', database: 'postgres' });
      expect(run).toHaveBeenCalledWith(
        ['create', 'my-app', '--stack', 'saas', '--database', 'postgres'],
        PROGRAM
      );
    });

    test('forwards every supported option', async () => {
      const { run, commands } = fakeStacks();
      await commands.create('my-app', {
        stack: 'api',
        database: 'mysql',
        modules: 'auth,billing',
        packageManager: 'pnpm',
        registry: 'bundled',
        install: false,
        link: true,
        linkMoro: '../moro',
        linkClient: '../client',
      });
      expect(run).toHaveBeenCalledWith(
        [
          'create',
          'my-app',
          '--stack',
          'api',
          '--database',
          'mysql',
          '--modules',
          'auth,billing',
          '--pm',
          'pnpm',
          '--registry',
          'bundled',
          '--no-install',
          '--link',
          '--link-moro',
          '../moro',
          '--link-client',
          '../client',
        ],
        PROGRAM
      );
    });

    test('returns the companion exit code', async () => {
      const { commands } = fakeStacks(2);
      await expect(commands.create('x', { stack: 'api' })).resolves.toBe(2);
    });
  });

  describe('add', () => {
    test('adds the modules to the current project', async () => {
      const { run, commands } = fakeStacks();
      await commands.add(['auth', 'billing']);
      expect(run).toHaveBeenCalledWith(['add', 'auth', 'billing'], PROGRAM);
    });

    test('forwards registry, force, no-install and project directory', async () => {
      const { run, commands } = fakeStacks();
      await commands.add(['./notes'], {
        registry: 'bundled',
        force: true,
        install: false,
        dir: '../app',
      });
      expect(run).toHaveBeenCalledWith(
        ['--cwd', '../app', 'add', './notes', '--registry', 'bundled', '--force', '--no-install'],
        PROGRAM
      );
    });

    test('forwards replace, so a provider can be swapped in one step', async () => {
      const { run, commands } = fakeStacks();
      await commands.add(['mail-resend'], { replace: true });
      expect(run).toHaveBeenCalledWith(['add', 'mail-resend', '--replace'], PROGRAM);
    });
  });

  describe('modules', () => {
    test('lists modules and stacks through the companion list command', async () => {
      const { run, commands } = fakeStacks();
      await commands.modules();
      expect(run).toHaveBeenCalledWith(['list'], PROGRAM);
    });

    test('forwards --registry', async () => {
      const { run, commands } = fakeStacks();
      await commands.modules({ registry: 'bundled' });
      expect(run).toHaveBeenCalledWith(['list', '--registry', 'bundled'], PROGRAM);
    });
  });
});
