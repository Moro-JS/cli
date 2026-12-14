// Stack commands: thin delegation to `@morojs/stacks/cli`, the package that creates and
// manages projects made of modules. It owns the argument parser, the prompts, the output
// and the exit codes; this file only hands it the arguments.
//
// `@morojs/stacks` is an OPTIONAL peer of the CLI and is ESM, so it's loaded via a
// true dynamic import (the `Function` indirection keeps it a real `import()` even
// though this file compiles to CommonJS). When it is not installed next to the CLI,
// which is the normal case under `npx @morojs/cli`, the command runs through `npx`
// instead, so `npx @morojs/cli init my-app --stack saas` works with nothing set up.

import { spawn } from 'child_process';

// Bypass TS's CommonJS transpilation of import() so we get a native ESM import.
const dynamicImport = new Function('specifier', 'return import(specifier)') as StacksLoader;

export type StacksLoader = (specifier: string) => Promise<any>;

/** Runs `@morojs/stacks` through npx with the terminal attached; resolves with its exit code. */
export type StacksRunner = (argv: string[]) => Promise<number>;

const runThroughNpx: StacksRunner = argv =>
  new Promise((resolve, reject) => {
    const child = spawn('npx', ['--yes', '@morojs/stacks', ...argv], {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });

export interface StackCreateOptions {
  stack: string;
  database?: string;
  modules?: string;
  packageManager?: string;
  registry?: string;
  install?: boolean;
  link?: boolean;
  linkMoro?: string;
  linkClient?: string;
}

export interface StackAddOptions {
  registry?: string;
  /** Swap a provider: the installed provider of the same capability is removed in the same step. */
  replace?: boolean;
  force?: boolean;
  install?: boolean;
  dir?: string;
}

const flag = (name: string, value: string | undefined): string[] =>
  value ? [`--${name}`, value] : [];

export class StackCommands {
  constructor(
    private readonly load: StacksLoader = dynamicImport,
    private readonly npx: StacksRunner = runThroughNpx
  ) {}

  /**
   * Runs the companion's own command line with `argv` and returns its exit code. An installed
   * `@morojs/stacks` is used directly; without one the same arguments go to `npx @morojs/stacks`.
   */
  async run(argv: string[]): Promise<number> {
    let cli: { run(argv: string[], io?: { programName?: string }): Promise<number> };
    try {
      cli = await this.load('@morojs/stacks/cli');
    } catch {
      try {
        return await this.npx(argv);
      } catch {
        throw new Error(
          'Stack commands require the @morojs/stacks package, and npx could not run it.\n' +
            'Install it with: npm install -g @morojs/stacks (or add it to your project with npm install --save-dev @morojs/stacks)'
        );
      }
    }
    // The companion prints command lines in its usage and hints; show the one the user typed.
    return cli.run(argv, { programName: 'morojs-cli stack' });
  }

  /** `init <name> --stack <stack>`: creates a project from a stack. */
  create(projectName: string, options: StackCreateOptions): Promise<number> {
    return this.run([
      'create',
      projectName,
      ...flag('stack', options.stack),
      ...flag('database', options.database),
      ...flag('modules', options.modules),
      ...flag('pm', options.packageManager),
      ...flag('registry', options.registry),
      ...(options.install === false ? ['--no-install'] : []),
      ...(options.link ? ['--link'] : []),
      ...flag('link-moro', options.linkMoro),
      ...flag('link-client', options.linkClient),
    ]);
  }

  /** `add <module...>`: adds modules to the current project. */
  add(modules: string[], options: StackAddOptions = {}): Promise<number> {
    return this.run([
      ...flag('cwd', options.dir),
      'add',
      ...modules,
      ...flag('registry', options.registry),
      ...(options.replace ? ['--replace'] : []),
      ...(options.force ? ['--force'] : []),
      ...(options.install === false ? ['--no-install'] : []),
    ]);
  }

  /** `modules`: lists the modules and stacks of the configured registries. */
  modules(options: { registry?: string } = {}): Promise<number> {
    return this.run(['list', ...flag('registry', options.registry)]);
  }
}
