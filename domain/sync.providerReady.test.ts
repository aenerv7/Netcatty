import assert from 'node:assert/strict';
import test from 'node:test';
import { hasProviderConnectionData, isProviderReadyForSync } from './sync';

test('hasProviderConnectionData treats falsy scalar configs as present', () => {
  assert.equal(hasProviderConnectionData({ config: false }), true);
  assert.equal(hasProviderConnectionData({ config: 0 }), true);
  assert.equal(hasProviderConnectionData({ config: '' }), true);
  assert.equal(hasProviderConnectionData({ config: null as never }), true);
  assert.equal(hasProviderConnectionData({}), false);
  assert.equal(hasProviderConnectionData({ tokens: undefined }), false);
});

test('only supported providers with a configuration can retry errors', () => {
  for (const config of [false, 0, '', null, undefined]) {
    assert.equal(isProviderReadyForSync({ provider: 'webdav', status: 'error', config }), false);
  }
  assert.equal(isProviderReadyForSync({ provider: 'webdav', status: 'error', config: {} }), true);
  assert.equal(isProviderReadyForSync({ provider: 's3', status: 'error', config: {} }), true);
  assert.equal(isProviderReadyForSync({ provider: 'github', status: 'error', config: {} }), false);
  assert.equal(isProviderReadyForSync({ provider: 's3', status: 'disconnected', config: {} }), false);
});
