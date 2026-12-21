import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILTIN_CLOUD_PROVIDERS, SYNC_STORAGE_KEYS, isProviderReadyForSync } from '../../../domain/sync';
import { providerConnectionStorageKey } from '../../../domain/cloudProviderIds';
import { createAdapter } from '../adapters';
import { CloudSyncManager } from '../CloudSyncManager';
import {
  getConnectedAdapterImpl,
  handleStorageEventImpl,
  loadInitialStateImpl,
  loadProviderConnectionImpl,
} from './stateAndSecurityMethods';

const plugin = 'com.example.backup.sync';
const unsupported = ['github', 'google', 'onedrive', plugin, 'unknown', '__proto__'];

function restoredManager() {
  const storage = new Map<string, unknown>([
    [SYNC_STORAGE_KEYS.DEVICE_ID, 'test-device'],
    [SYNC_STORAGE_KEYS.DEVICE_NAME, 'Test Device'],
    [SYNC_STORAGE_KEYS.PLUGIN_CLOUD_PROVIDERS, [plugin]],
    [SYNC_STORAGE_KEYS.PROVIDER_WEBDAV, { provider: 'webdav', config: { endpoint: 'https://vault.test' } }],
  ]);
  for (const provider of unsupported) {
    storage.set(providerConnectionStorageKey(provider), { provider, status: 'connected', tokens: { accessToken: 'old' } });
  }
  const original = structuredClone(storage);
  const manager = {
    loadFromStorage: (key: string) => {
      for (const id of unsupported) {
        assert.notEqual(key, providerConnectionStorageKey(id));
      }
      return storage.get(key);
    },
    saveToStorage: (key: string, value: unknown) => storage.set(key, value),
    loadProviderConnection(provider: string) {
      return loadProviderConnectionImpl.call(this, provider);
    },
  };
  return { manager, storage, original };
}

describe('sync provider policy', () => {
  it('restores only WebDAV and S3 without reading legacy credentials or changing storage', (t) => {
    const previous = globalThis.window;
    Object.defineProperty(globalThis, 'window', { value: { localStorage: {} }, configurable: true });
    t.after(() => {
      if (previous === undefined) {
        Reflect.deleteProperty(globalThis, 'window');
      } else {
        Object.defineProperty(globalThis, 'window', { value: previous, configurable: true });
      }
    });
    const { manager, storage, original } = restoredManager();
    const state = loadInitialStateImpl.call(manager);
    assert.deepEqual(BUILTIN_CLOUD_PROVIDERS, ['webdav', 's3']);
    assert.deepEqual(Object.keys(state.providers), ['webdav', 's3']);
    assert.equal(state.providers.webdav.status, 'connected');
    assert.equal(state.providers.s3.status, 'disconnected');
    for (const provider of unsupported) {
      handleStorageEventImpl.call({ ...manager, state }, { storageArea: window.localStorage, key: providerConnectionStorageKey(provider), newValue: '{}' } as StorageEvent);
    }
    assert.deepEqual(Object.keys(state.providers), ['webdav', 's3']);
    assert.deepEqual(storage, original);
  });

  it('does not reinterpret a mismatched record or OAuth tokens as S3 credentials', () => {
    const { manager, storage } = restoredManager();
    for (const record of [{ provider: plugin, config: { endpoint: 'https://wrong.test' } }, { tokens: { accessToken: 'old' } }]) {
      storage.set(SYNC_STORAGE_KEYS.PROVIDER_S3, record);
      assert.deepEqual(manager.loadProviderConnection('s3'), { provider: 's3', status: 'disconnected' });
      assert.equal(storage.get(SYNC_STORAGE_KEYS.PROVIDER_S3), record);
    }
  });

  it('has no browser, device, revision or plugin auth entry points', () => {
    for (const method of ['startProviderAuth', 'completeGitHubAuth', 'completePKCEAuth', 'connectPluginProvider', 'getGistRevisionHistory', 'downloadGistRevision']) {
      assert.equal(method in CloudSyncManager.prototype, false, method);
    }
  });

  for (const provider of unsupported) {
    it(`rejects ${provider} before adapter reuse, sync or disconnect`, async () => {
      const connection = { provider, status: 'connected' as const };
      assert.equal(isProviderReadyForSync(connection), false);
      const subject = {
        providerDecrypted: { [provider]: true },
        state: { providers: { [provider]: connection } },
        adapters: new Map([[provider, { isAuthenticated: true }]]),
      };
      await assert.rejects(createAdapter(provider), /unsupported/i);
      await assert.rejects(getConnectedAdapterImpl.call(subject, provider), /unsupported/i);
      const api = CloudSyncManager.prototype;
      assert.throws(() => api.getAdapter.call(subject, provider), /unsupported/i);
      await assert.rejects(api.inspectProviderRemote.call(subject, provider), /unsupported/i);
      await assert.rejects(api.syncToProvider.call(subject, provider, {}), /unsupported/i);
      await assert.rejects(api.downloadFromProvider.call(subject, provider), /unsupported/i);
      await assert.rejects(api.disconnectProvider.call(subject, provider), /unsupported/i);
      await assert.rejects(api.connectConfigProvider.call(subject, provider, {}), /unsupported/i);
    });
  }
});
