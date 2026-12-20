import assert from 'node:assert/strict';
import test from 'node:test';
import { checkForUpdates, getReleaseUrl } from './updateService';

const REPO_URL = 'https://github.com/aenerv7/PiTTY';

test('manual checks and release links use only PiTTY', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    tag_name: 'v1.2.4', html_url: `${REPO_URL}/releases/tag/v1.2.4`,
  }));
  const result = await checkForUpdates('1.2.3');
  assert.equal(request.mock.calls[0].arguments[0], 'https://api.github.com/repos/aenerv7/PiTTY/releases/latest');
  assert.equal(result.hasUpdate, true);
  assert.equal(getReleaseUrl(), `${REPO_URL}/releases`);
  assert.equal(getReleaseUrl(result.latestRelease?.version), `${REPO_URL}/releases/tag/v1.2.4`);
});

test('no published release is not a successful version comparison', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const result = await checkForUpdates('1.2.3');
  assert.match(result.error ?? '', /404/);
  assert.equal(result.latestRelease, null);
});
