import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalTerminalWithCurrentShellImpl, handleCreateLocalTerminalImpl } from './AppHandlers';
import { createLocalTerminalSession, type LocalTerminalOptions } from '../state/sessionFactories';
import { resolveSessionTabTitle } from '../../domain/sessionTabTitle';
import { resolveShellSetting } from '../../lib/useDiscoveredShells';

function createCtx(overrides?: {
  localShell?: string;
  localShellArgs?: string[];
  discoveredShells?: DiscoveredShell[];
}) {
  const created: LocalTerminalOptions[] = [];
  const logs: Array<{ hostLabel: string }> = [];
  const localShell = overrides?.localShell ?? '';
  const localShellArgs = overrides?.localShellArgs ?? [];
  const discoveredShells = overrides?.discoveredShells ?? [];
  const getCtx = () => ({
    addConnectionLog: (entry: { hostLabel: string }) => {
      logs.push(entry);
    },
    classifyLocalShellType: () => 'unknown',
    createLocalTerminal: (options: LocalTerminalOptions) => {
      created.push(options);
      return 'session-1';
    },
    discoveredShells,
    resolveShellSetting,
    systemInfoRef: { current: { username: 'qi', hostname: 'box' } },
    terminalSettings: { localShell, localShellArgs },
  });
  return { getCtx, created, logs };
}

const shells: DiscoveredShell[] = [
  { id: 'bash', name: 'Bash', command: '/bin/bash', icon: 'bash' },
  { id: 'zsh', name: 'Zsh', command: '/bin/zsh', args: ['-l'], icon: 'zsh', isDefault: true },
];

for (const open of [createLocalTerminalWithCurrentShellImpl, handleCreateLocalTerminalImpl]) {
  test(`${open.name} labels the system default without overriding the backend launch`, () => {
    const { getCtx, created } = createCtx({ discoveredShells: shells });
    open(getCtx);
    const session = createLocalTerminalSession('session-1', created[0]);
    assert.equal(resolveSessionTabTitle(session, 'off'), 'Zsh');
    assert.equal(session.localShellIcon, 'zsh');
    assert.equal(session.localShell, undefined);
    assert.equal(session.localShellArgs, undefined);
    assert.equal(resolveSessionTabTitle({ ...session, customName: 'build' }, 'off'), 'build');
  });

  test(`${open.name} uses the configured shell rather than the system default`, () => {
    const { getCtx, created } = createCtx({
      discoveredShells: shells, localShell: '/opt/bin/fish', localShellArgs: ['-i'],
    });
    open(getCtx);
    assert.equal(created[0].shellName, 'Fish');
    assert.equal(created[0].shellIcon, 'fish');
    assert.deepEqual(created[0].shellArgs, ['-i']);
  });
}

test('local tabs distinguish profiles sharing the same executable', () => {
  const { getCtx, created, logs } = createCtx({
    localShell: 'wsl-debian',
    discoveredShells: [
      { id: 'wsl-ubuntu', command: 'wsl.exe', name: 'Ubuntu (WSL)', icon: 'ubuntu', args: ['-d', 'Ubuntu'] },
      { id: 'wsl-debian', command: 'wsl.exe', name: 'Debian (WSL)', icon: 'debian', args: ['-d', 'Debian'] },
    ],
  });
  handleCreateLocalTerminalImpl(getCtx);
  assert.equal(created[0].shellName, 'Debian (WSL)');
  assert.equal(logs[0].hostLabel, 'Debian (WSL)');
  assert.deepEqual(created[0].shellArgs, ['-d', 'Debian']);
});

test('an executable path uses its discovered profile name and icon', () => {
  const gitBash = { id: 'git-bash', command: String.raw`C:\Git\bin\bash.exe`, name: 'Git Bash', icon: 'git-bash' };
  const { getCtx, created } = createCtx({ discoveredShells: [gitBash], localShell: gitBash.command });
  createLocalTerminalWithCurrentShellImpl(getCtx);
  assert.equal(created[0].shellName, 'Git Bash');
  assert.equal(created[0].shellIcon, 'git-bash');
  assert.equal(created[0].shellArgs, undefined);
});

test('an unnamed explicit executable uses its filename, not the configured shell', () => {
  const { getCtx, created } = createCtx({ discoveredShells: shells, localShell: 'bash' });
  handleCreateLocalTerminalImpl(getCtx, { command: String.raw`C:\Tools\MyShell.exe` });
  assert.equal(created[0].shellName, 'MyShell');
});

test('create local terminal resolves Settings custom absolute path when no shell arg is passed', () => {
  const custom = String.raw`C:\Users\lybing\AppData\Local\Programs\nu\bin\nu.exe`;
  const { getCtx, created } = createCtx({ localShell: custom });
  handleCreateLocalTerminalImpl(getCtx as never);
  assert.equal(created.length, 1);
  assert.equal(created[0].shell, custom);
});

test('create local terminal ignores MouseEvent-like first args and still uses Settings shell (#4085)', () => {
  const custom = String.raw`C:\Users\lybing\AppData\Local\Programs\nu\bin\nu.exe`;
  const { getCtx, created } = createCtx({ localShell: custom });
  // Vault header historically used onClick={handleCreateLocalTerminal}, so React
  // passes the click event as the first argument.
  const fakeClickEvent = { type: 'click', target: {}, preventDefault() {} };
  handleCreateLocalTerminalImpl(getCtx as never, fakeClickEvent as never);
  assert.equal(created.length, 1);
  assert.equal(created[0].shell, custom);
});

test('create local terminal still honors an explicit shell object', () => {
  const { getCtx, created } = createCtx({ localShell: 'pwsh' });
  handleCreateLocalTerminalImpl(getCtx as never, {
    command: String.raw`D:\portable\zsh\zsh.exe`,
    args: ['-l'],
    name: 'Portable Zsh',
    icon: 'zsh',
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].shell, String.raw`D:\portable\zsh\zsh.exe`);
  assert.deepEqual(created[0].shellArgs, ['-l']);
  assert.equal(created[0].shellName, 'Portable Zsh');
  assert.equal(created[0].shellIcon, 'zsh');
});
