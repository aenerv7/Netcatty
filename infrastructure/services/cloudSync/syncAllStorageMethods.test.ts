import test from "node:test";
import assert from "node:assert/strict";

import { EncryptionService } from "../EncryptionService.ts";
import { withSyncReliabilityMeta } from "../../../domain/syncReliability.ts";
import {
  clearProviderMergeStateImpl,
  commitRemoteInspectionImpl,
  saveSyncAnchorImpl,
} from "./authMethods.ts";
import {
  selectConvergentSyncToProviderResult,
  syncToProviderImpl,
  uploadToProviderImpl,
} from "./providerSyncMethods.ts";
import {
  clearSyncBaseImpl,
  loadSyncSnapshotsImpl,
  saveSyncBaseImpl,
  syncAllProvidersImpl,
} from "./syncAllStorageMethods.ts";
import type {
  CloudProvider,
  SyncedFile,
  SyncPayload,
  SyncResult,
} from "../../../domain/sync.ts";
import { setConvergentSyncLocalConfig } from "../convergentSyncConfig.ts";
import { saveProviderConnectionImpl } from "./stateAndSecurityMethods.ts";
import {
  SYNC_BLOB_IDB_STORE_NAME,
  resetSyncBlobIdbForTests,
} from "./syncBlobIdbStorage.ts";
import { installFakeIndexedDb } from "../../../application/state/testSupport/fakeIndexedDb.ts";

function payload(hostId: string): SyncPayload {
  return payloadWithHosts([hostId]);
}

function payloadWithHosts(hostIds: string[]): SyncPayload {
  return {
    hosts: hostIds.map((hostId) => ({
      id: hostId,
      label: hostId,
      hostname: `${hostId}.example.com`,
      port: 22,
      username: "root",
      tags: [],
      os: "linux",
    })),
    keys: [],
    identities: [],
    proxyProfiles: [],
    snippets: [],
    customGroups: [],
    snippetPackages: [],
    portForwardingRules: [],
    groupConfigs: [],
    settings: undefined,
    syncedAt: 0,
  };
}

function remoteFile(provider: CloudProvider, version: number, updatedAt: number): SyncedFile {
  return {
    meta: {
      version,
      updatedAt,
      deviceId: `${provider}-device`,
      deviceName: provider,
      appVersion: "0.0.0",
      iv: "",
      salt: "",
      algorithm: "AES-256-GCM",
      kdf: "PBKDF2",
      kdfIterations: 1,
    },
    payload: provider,
  };
}

for (const syncAll of [false, true]) {
  test(`${syncAll ? 'all providers' : 'one provider'} preserves a smaller restored vault against a current remote without a base`, async () => {
    const originalDecrypt = EncryptionService.decryptPayload;
    const originalEncrypt = EncryptionService.encryptPayload;
    let remote = payloadWithHosts(['kept', 'survivor']);
    const local = payload('kept');
    local.hosts[0].label = 'restored local edit';
    let uploads = 0;
    let storedBase: SyncPayload | null = null;
    let checkedFile = remoteFile('webdav', 3, 300);
    EncryptionService.decryptPayload = async () => remote;
    EncryptionService.encryptPayload = async (outgoing) => ({ ...checkedFile, payload: JSON.stringify(outgoing) });
    try {
      const subject = {
        masterPassword: 'pw',
        adapters: new Map(),
        providerDecryptSeq: { webdav: 0 },
        state: {
          securityState: 'UNLOCKED', providers: { webdav: { status: 'connected' } },
          syncStrategy: 'smartMergePreserve', syncState: 'IDLE', lastError: null,
          localVersion: 3, deviceId: 'local', deviceName: 'Local',
        },
        getConnectedAdapter: async () => ({}),
        checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedFile }),
        loadSyncBase: async () => storedBase,
        saveSyncBase: async (incoming: SyncPayload) => { storedBase = incoming; },
        saveSyncAnchor: async () => {}, saveProviderConnection: async () => {},
        saveSyncConfig: () => {}, notifyStateChange: () => {}, updateProviderStatus: () => {},
        emit: () => {}, exitBlockedState: () => {}, addSyncHistoryEntry: () => {},
        uploadToProvider: async (provider: CloudProvider, _adapter: unknown, file: SyncedFile, outgoing: SyncPayload) => {
          uploads += 1;
          remote = outgoing;
          storedBase = outgoing;
          checkedFile = file;
          return { success: true, provider, action: 'upload' as const, version: 4 };
        },
      };
      const result = syncAll
        ? (await syncAllProvidersImpl.call(subject, local)).get('webdav')!
        : await syncToProviderImpl.call(subject, 'webdav', local);
      assert.equal(result.success, true);
      assert.deepEqual(remote.hosts.map((host) => host.id).sort(), ['kept', 'survivor']);
      assert.equal(remote.hosts.find((host) => host.id === 'kept')?.label, 'restored local edit');
      assert.equal(result.mergedPayload?.hosts.length, 2);
      assert.equal(uploads, 1);
      if (syncAll) await syncAllProvidersImpl.call(subject, remote);
      else await syncToProviderImpl.call(subject, 'webdav', remote);
      assert.equal(uploads, 1, 'a second unchanged sync must not upload');
    } finally {
      EncryptionService.decryptPayload = originalDecrypt;
      EncryptionService.encryptPayload = originalEncrypt;
    }
  });

  test(`${syncAll ? 'all providers' : 'one provider'} retains cloud chats when the local device opts out`, async () => {
    const originalDecrypt = EncryptionService.decryptPayload;
    const originalEncrypt = EncryptionService.encryptPayload;
    const remote = payload('kept');
    remote.aiSessions = [{ id: 'chat', title: 'Cloud history', agentId: 'catty', scope: { type: 'global' }, messages: [], createdAt: 0, updatedAt: 1 }];
    let outgoing: SyncPayload | undefined;
    EncryptionService.decryptPayload = async () => remote;
    EncryptionService.encryptPayload = async () => remoteFile('webdav', 4, 400);
    try {
      const subject = {
        masterPassword: 'pw', adapters: new Map(), providerDecryptSeq: { webdav: 0 },
        state: {
          securityState: 'UNLOCKED', providers: { webdav: { status: 'connected' } },
          syncStrategy: 'smartMerge', syncState: 'IDLE', lastError: null,
          localVersion: 3, deviceId: 'local', deviceName: 'Local',
        },
        getConnectedAdapter: async () => ({}),
        checkProviderConflict: async () => ({ conflict: false, remoteFile: remoteFile('webdav', 3, 300) }),
        loadSyncBase: async () => null, updateProviderStatus: () => {},
        notifyStateChange: () => {}, emit: () => {}, exitBlockedState: () => {},
        uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, incoming: SyncPayload) => {
          outgoing = incoming;
          return { success: true, provider, action: 'upload' as const };
        },
      };
      const local = payloadWithHosts(['kept', 'new-local-host']);
      const result = syncAll
        ? (await syncAllProvidersImpl.call(subject, local)).get('webdav')!
        : await syncToProviderImpl.call(subject, 'webdav', local);
      assert.equal(result.success, true);
      assert.deepEqual(outgoing?.aiSessions, remote.aiSessions);
      assert.equal(local.aiSessions, undefined, 'opt-out must not collect or mutate local history');
    } finally {
      EncryptionService.decryptPayload = originalDecrypt;
      EncryptionService.encryptPayload = originalEncrypt;
    }
  });
}

for (const mode of ['provider', 'all', 'override'] as const) {
  for (const clearChats of [false, true]) {
    test(`${mode} keep-local ${clearChats ? 'honors explicit chat clearing' : 'retains omitted chats from the newer conflicting remote'}`, async () => {
      const originalDecrypt = EncryptionService.decryptPayload;
      const originalEncrypt = EncryptionService.encryptPayload;
      const session = (id: string): NonNullable<SyncPayload['aiSessions']>[number] => ({
        id, title: id, agentId: 'catty', scope: { type: 'global' }, createdAt: 0, updatedAt: 1, messages: [],
      });
      const base = { ...payload('same-host'), aiSessions: [session('old-chat')] };
      const remote = { ...payload('same-host'), aiSessions: [session('old-chat'), session('new-cloud-chat')] };
      remote.hosts[0].label = 'New cloud edit';
      const local = payload('same-host');
      local.hosts[0].label = 'Keep this local edit';
      if (clearChats) local.aiSessions = [];
      let outgoing: SyncPayload | undefined;
      EncryptionService.decryptPayload = async () => remote;
      EncryptionService.encryptPayload = async () => remoteFile('webdav', 6, 600);
      try {
        const subject = {
          masterPassword: 'pw', adapters: new Map(), providerDecryptSeq: { webdav: 0 },
          state: {
            securityState: 'UNLOCKED', providers: { webdav: { status: 'connected' } },
            syncStrategy: mode === 'override' ? 'smartMerge' : 'preferLocal',
            syncState: 'IDLE', lastError: null, localVersion: 3, deviceId: 'local', deviceName: 'Local',
          },
          getConnectedAdapter: async () => ({}),
          checkProviderConflict: async () => ({ conflict: true, remoteFile: remoteFile('webdav', 5, 500) }),
          loadSyncBase: async () => base,
          updateProviderStatus: () => {}, notifyStateChange: () => {},
          emit: () => {}, exitBlockedState: () => {},
          uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, incoming: SyncPayload) => {
            outgoing = incoming;
            return { success: true, provider, action: 'upload' as const };
          },
        };
        const result = mode === 'provider'
          ? await syncToProviderImpl.call(subject, 'webdav', local)
          : (await syncAllProvidersImpl.call(subject, local, mode === 'override' ? { conflictActionOverride: 'upload-local' } : {})).get('webdav');
        assert.equal(result?.success, true);
        assert.equal(outgoing?.hosts[0].label, 'Keep this local edit');
        assert.deepEqual(outgoing?.aiSessions?.map((entry) => entry.id), clearChats ? [] : ['old-chat', 'new-cloud-chat']);
        assert.deepEqual(local.aiSessions, clearChats ? [] : undefined);
      } finally {
        EncryptionService.decryptPayload = originalDecrypt;
        EncryptionService.encryptPayload = originalEncrypt;
      }
    });
  }
}

test("provider identity changes clear v1 base, v2 baseline, and remote anchor together", () => {
  const removed: string[] = [];
  const manager = {
    syncBaseKey: (provider: CloudProvider) => `base:${provider}`,
    convergentProviderBaselineKey: (provider: CloudProvider) => `convergent:${provider}`,
    removeFromStorage: (key: string) => removed.push(key),
    clearSyncAnchor: (provider: CloudProvider) => removed.push(`anchor:${provider}`),
  };

  clearProviderMergeStateImpl.call(manager, "webdav");

  assert.deepEqual(removed, ["base:webdav", "convergent:webdav", "anchor:webdav"]);
});

test("clearing all merge bases also removes every convergent provider baseline", () => {
  const removed = new Set<string>();
  const providers: CloudProvider[] = ["webdav", "s3"];
  const manager = {
    removeFromStorage: (key: string) => removed.add(key),
    syncBaseKey: (provider?: CloudProvider) => `base:${provider ?? "default"}`,
    syncSnapshotsKey: (provider?: CloudProvider) => `snapshots:${provider ?? "default"}`,
    convergentProviderBaselineKey: (provider: CloudProvider) => `convergent:${provider}`,
    clearSyncAnchor: () => {},
  };

  clearSyncBaseImpl.call(manager);

  for (const provider of providers) {
    assert.equal(removed.has(`convergent:${provider}`), true);
  }
});

test("syncAllProviders uses the newest cloud payload without merging other remotes when cloud wins", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;

  const webdavRemote = remoteFile("webdav", 3, 300);
  const s3Remote = remoteFile("s3", 2, 200);
  const webdavPayload = payload("webdav-winner");
  const localPayload = payload("local");
  const uploaded: Array<{ provider: CloudProvider; payload: SyncPayload }> = [];
  const committed: CloudProvider[] = [];

  EncryptionService.decryptPayload = async (file: SyncedFile) => {
    if (file === webdavRemote) return webdavPayload;
    return payload("s3-loser");
  };
  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 4, 400),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "preferCloud",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async (provider: CloudProvider) => ({
        conflict: true,
        remoteFile: provider === "webdav" ? webdavRemote : s3Remote,
      }),
      loadSyncBase: async () => payload("base"),
      commitRemoteInspection: async (provider: CloudProvider) => {
        committed.push(provider);
      },
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, outgoing: SyncPayload) => {
        uploaded.push({ provider, payload: outgoing });
        return { success: true, provider, action: "upload" as const, version: 4 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);

    assert.equal(results.get("webdav")?.action, "download");
    assert.deepEqual(results.get("webdav")?.mergedPayload, webdavPayload);
    assert.equal(results.get("webdav")?.remoteFile, webdavRemote);
    assert.equal(uploaded.length, 1);
    assert.equal(uploaded[0].provider, "s3");
    assert.equal(uploaded[0].payload.hosts[0]?.id, "webdav-winner");
    assert.equal(uploaded[0].payload.syncMeta?.schemaVersion, 1);
    assert.deepEqual(committed, []);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncToProvider uses the checked remote as metadata base when no stored base exists", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 3, 300);
  const remotePayload = payloadWithHosts(["kept", "deleted-on-local"]);
  const localPayload = payload("kept");
  let uploadedPayload: SyncPayload | undefined;

  EncryptionService.decryptPayload = async (file: SyncedFile) => {
    assert.equal(file, checkedRemote);
    return remotePayload;
  };
  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 4, 400),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => null,
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, outgoing: SyncPayload) => {
        uploadedPayload = outgoing;
        return { success: true, provider, action: "upload" as const, version: 4 };
      },
      exitBlockedState: () => {},
    };

    const result = await syncToProviderImpl.call(manager, "webdav", localPayload);

    assert.equal(result.success, true);
    assert.deepEqual(uploadedPayload?.syncMeta?.deletions, [{
      entityType: "hosts",
      id: "deleted-on-local",
      deletedAt: uploadedPayload?.syncMeta?.generatedAt,
      deviceId: "local-device",
    }]);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncToProvider refuses to downgrade a checked convergent remote", async () => {
  const checkedRemote = remoteFile("webdav", 3, 300);
  checkedRemote.meta.syncSchemaVersion = 2;
  let encrypted = false;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  EncryptionService.encryptPayload = async () => {
    encrypted = true;
    return checkedRemote;
  };
  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: { webdav: { status: "connected" } },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      addSyncHistoryEntry: () => {},
    };

    const result = await syncToProviderImpl.call(manager, "webdav", payload("local"));

    assert.equal(result.success, false);
    assert.equal(encrypted, false);
    assert.match(result.error ?? "", /Enable or migrate convergent sync/);
  } finally {
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncToProvider aborts an upload when the master key changes after encryption", async () => {
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const localPayload = payload("local");
  let generation = 0;
  let uploaded = false;

  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => {
    generation += 1;
    return {
      ...remoteFile("webdav", 2, 200),
      payload: JSON.stringify(outgoing),
    };
  };

  try {
    const manager = {
      masterPassword: "old-master-password",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getSyncSecurityGeneration: () => 0,
      assertSyncSecurityGeneration: (expected: number) => {
        if (generation !== expected) {
          throw new Error("Sync cancelled because master key changed");
        }
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false }),
      loadSyncBase: async () => null,
      uploadToProvider: async (provider: CloudProvider) => {
        uploaded = true;
        return { success: true, provider, action: "upload" as const, version: 2 };
      },
      exitBlockedState: () => {},
      addSyncHistoryEntry: () => {},
    };

    const result = await syncToProviderImpl.call(manager, "webdav", localPayload);

    assert.equal(uploaded, false);
    assert.equal(result.success, false);
    assert.match(result.error ?? "", /master key changed/);
  } finally {
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("uploadToProvider skips local commits when the master key changes during upload", async () => {
  let generation = 0;
  let savedAnchor = false;
  let savedBase = false;
  let savedProvider = false;
  const file = remoteFile("webdav", 2, 200);

  const manager = {
    providerDecryptSeq: { webdav: 0 },
    state: {
      providers: {
        webdav: { enabled: true, connected: true, status: "syncing" },
      },
      lastError: null,
      syncState: "SYNCING",
      localVersion: 1,
      localUpdatedAt: 100,
      remoteVersion: 1,
      remoteUpdatedAt: 100,
      deviceName: "Local",
    },
    assertSyncSecurityGeneration: (expected: number) => {
      if (generation !== expected) {
        throw new Error("Sync cancelled because master key changed");
      }
    },
    saveSyncConfig: () => {},
    saveSyncBase: async () => {
      savedBase = true;
    },
    saveSyncAnchor: async () => {
      savedAnchor = true;
    },
    saveProviderConnection: async () => {
      savedProvider = true;
    },
    notifyStateChange: () => {},
    addSyncHistoryEntry: () => {},
    updateProviderStatus: () => {},
    emit: () => {},
  };

  const adapter = {
    upload: async () => {
      generation += 1;
      return "resource-id";
    },
  };

  const result = await uploadToProviderImpl.call(
    manager,
    "webdav",
    adapter,
    file,
    payload("local"),
    0,
  );

  assert.equal(result.success, false);
  assert.match(result.error ?? "", /master key changed/);
  assert.equal(savedBase, false);
  assert.equal(savedAnchor, false);
  assert.equal(savedProvider, false);
});

test("syncAllProviders uses the checked remote as metadata base when provider base is missing", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 3, 300);
  const remotePayload = payloadWithHosts(["kept", "deleted-on-local"]);
  const localPayload = payload("kept");
  let uploadedPayload: SyncPayload | undefined;

  EncryptionService.decryptPayload = async (file: SyncedFile) => {
    assert.equal(file, checkedRemote);
    return remotePayload;
  };
  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 4, 400),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: false, connected: false, status: "disconnected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => null,
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, outgoing: SyncPayload) => {
        uploadedPayload = outgoing;
        return { success: true, provider, action: "upload" as const, version: 4 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);

    assert.equal(results.get("webdav")?.success, true);
    assert.deepEqual(uploadedPayload?.syncMeta?.deletions, [{
      entityType: "hosts",
      id: "deleted-on-local",
      deletedAt: uploadedPayload?.syncMeta?.generatedAt,
      deviceId: "local-device",
    }]);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("commitRemoteInspection saves the comparison base before advancing the remote anchor", async () => {
  const calls: string[] = [];
  const file = remoteFile("webdav", 5, 500);
  const incoming = payload("cloud");
  const manager = {
    providerDecryptSeq: { webdav: 0 },
    state: {
      providers: {
        webdav: { resourceId: "old", lastSync: 0, lastSyncVersion: 0 },
      },
      localVersion: 0,
      localUpdatedAt: 0,
      remoteVersion: 0,
      remoteUpdatedAt: 0,
    },
    getConnectedAdapter: async () => ({ resourceId: "remote-resource" }),
    saveSyncConfig: () => calls.push("config"),
    saveSyncBase: async () => calls.push("base"),
    saveSyncAnchor: async () => calls.push("anchor"),
    saveProviderConnection: async () => calls.push("connection"),
    addSyncHistoryEntry: () => calls.push("history"),
    notifyStateChange: () => calls.push("notify"),
  };

  await commitRemoteInspectionImpl.call(manager, "webdav", file, incoming, {
    recordDownload: true,
  });

  assert.deepEqual(calls, ["base", "config", "anchor", "connection", "history", "notify"]);
});

test("commitRemoteInspection does not advance the remote anchor when saving the base fails", async () => {
  const calls: string[] = [];
  const manager = {
    providerDecryptSeq: { webdav: 0 },
    state: {
      providers: {
        webdav: { resourceId: "remote-resource", lastSync: 0, lastSyncVersion: 0 },
      },
      localVersion: 0,
      localUpdatedAt: 0,
      remoteVersion: 0,
      remoteUpdatedAt: 0,
    },
    getConnectedAdapter: async () => ({ resourceId: "remote-resource" }),
    saveSyncConfig: () => calls.push("config"),
    saveSyncBase: async () => {
      calls.push("base");
      throw new Error("base failed");
    },
    saveSyncAnchor: async () => calls.push("anchor"),
    saveProviderConnection: async () => calls.push("connection"),
    addSyncHistoryEntry: () => calls.push("history"),
    notifyStateChange: () => calls.push("notify"),
  };

  await assert.rejects(
    () => commitRemoteInspectionImpl.call(manager, "webdav", remoteFile("webdav", 5, 500), payload("cloud")),
    /base failed/,
  );

  assert.deepEqual(calls, ["base"]);
});

test("saveSyncBase reports storage failures so callers do not advance anchors", async () => {
  const originalWarn = console.warn;
  resetSyncBlobIdbForTests();
  const fakeIdb = installFakeIndexedDb({ failOpen: true });
  const manager = {
    state: {
      unlockedKey: {
        derivedKey: await crypto.subtle.generateKey(
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"],
        ),
      },
    },
    syncBaseKey: () => "sync-base",
  };

  console.warn = () => {};
  try {
    await assert.rejects(
      () => saveSyncBaseImpl.call(manager, payload("cloud"), "webdav"),
      /Unable to persist local sync baseline in IndexedDB/,
    );
  } finally {
    console.warn = originalWarn;
    resetSyncBlobIdbForTests();
    fakeIdb.restore();
  }
});

test("guarded provider saves cannot recreate state cleared during an await", async () => {
  const stored = new Map<string, unknown>();
  resetSyncBlobIdbForTests();
  const fakeIdb = installFakeIndexedDb();
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"],
  );
  let providerChanged = false;
  const assertProviderUnchanged = () => {
    if (providerChanged) throw new Error("provider changed");
  };
  const manager = {
    state: { unlockedKey: { derivedKey: key }, providers: { webdav: { resourceId: "old" } } },
    syncBaseKey: () => "base:webdav",
    syncSnapshotsKey: () => "snapshots:webdav",
    syncAnchorKey: () => "anchor:webdav",
    loadFromStorage: (storageKey: string) => stored.get(storageKey) ?? null,
    saveToStorage: (storageKey: string, value: unknown) => {
      stored.set(storageKey, value);
      return true;
    },
    removeFromStorage: (storageKey: string) => {
      stored.delete(storageKey);
    },
    createSyncedFileSignature: () => new Promise<string>((resolve) => {
      setImmediate(() => resolve("signature"));
    }),
  };
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await saveSyncBaseImpl.call(manager, payload("old"), "webdav");
    const baseSave = saveSyncBaseImpl.call(manager, payload("new"), "webdav", assertProviderUnchanged);
    queueMicrotask(() => {
      providerChanged = true;
      stored.delete("base:webdav");
      stored.delete("snapshots:webdav");
      const idbStore = fakeIdb.db.getOrCreateStore(SYNC_BLOB_IDB_STORE_NAME);
      idbStore.delete("base:webdav");
      idbStore.delete("snapshots:webdav");
    });
    await assert.rejects(baseSave, /provider changed/);
    assert.equal(stored.has("base:webdav"), false);
    assert.equal(stored.has("snapshots:webdav"), false);
    assert.deepEqual(fakeIdb.db.dumpStore(SYNC_BLOB_IDB_STORE_NAME), []);

    providerChanged = false;
    const anchorSave = saveSyncAnchorImpl.call(
      manager, "webdav", remoteFile("webdav", 7, 700), "old", assertProviderUnchanged,
    );
    queueMicrotask(() => { providerChanged = true; });
    await assert.rejects(anchorSave, /provider changed/);
    assert.equal(stored.has("anchor:webdav"), false);

    providerChanged = false;
    const connectionManager = {
      providerWriteSeq: { webdav: 0 },
      saveToStorage: (storageKey: string, value: unknown) => {
        stored.set(storageKey, value);
      },
    };
    const connectionSave = saveProviderConnectionImpl.call(connectionManager,
      "webdav", {
        provider: "webdav",
        status: "connected",
        tokens: { accessToken: "old" },
      }, undefined, assertProviderUnchanged);
    queueMicrotask(() => { providerChanged = true; });
    await assert.rejects(connectionSave, /provider changed/);
    assert.equal(stored.size, 0);

    providerChanged = false;
    const latestConnection = {
      provider: "webdav" as const,
      status: "connected" as const,
      tokens: { accessToken: "fresh" },
      resourceId: "resource-7",
    };
    const metadataManager = {
      providerWriteSeq: { webdav: 0 },
      loadProviderConnection: () => latestConnection,
      saveToStorage: (_storageKey: string, value: typeof latestConnection) => {
        stored.set("connection", value);
      },
    };
    await saveProviderConnectionImpl.call(metadataManager, "webdav", {
      ...latestConnection,
      tokens: { accessToken: "old" },
      lastSyncVersion: 7,
    }, undefined, assertProviderUnchanged, true);
    const savedConnection = stored.get("connection") as typeof latestConnection;
    assert.equal(savedConnection.tokens.accessToken, "fresh");
  } finally {
    console.warn = originalWarn;
    resetSyncBlobIdbForTests();
    fakeIdb.restore();
  }
});

test("saveSyncBase reports a missing local encryption key", async () => {
  const manager = {
    state: { unlockedKey: null },
    syncBaseKey: () => "sync-base",
    saveToStorage: () => {},
  };

  await assert.rejects(
    () => saveSyncBaseImpl.call(manager, payload("cloud"), "webdav"),
    /Sync base encryption key is unavailable/,
  );
});

test("saveSyncBase keeps a bounded encrypted snapshot history before replacing the base", async () => {
  const stored = new Map<string, string>();
  resetSyncBlobIdbForTests();
  const fakeIdb = installFakeIndexedDb();
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const manager = {
    state: { unlockedKey: { derivedKey: key } },
    syncBaseKey: (provider?: CloudProvider) => `base-${provider ?? "default"}`,
    syncSnapshotsKey: (provider?: CloudProvider) => `snapshots-${provider ?? "default"}`,
    saveToStorage: (storageKey: string, value: string) => stored.set(storageKey, value),
    loadFromStorage: (storageKey: string) => stored.get(storageKey),
    removeFromStorage: (storageKey: string) => stored.delete(storageKey),
  };

  try {
    await saveSyncBaseImpl.call(manager, payload("base-0"), "webdav");
    for (let i = 1; i <= 7; i += 1) {
      await saveSyncBaseImpl.call(manager, payload(`base-${i}`), "webdav");
    }

    const snapshots = await loadSyncSnapshotsImpl.call(manager, "webdav");

    assert.equal(snapshots.length, 5);
    assert.deepEqual(
      snapshots.map((snapshot) => snapshot.payload.hosts[0]?.id),
      ["base-6", "base-5", "base-4", "base-3", "base-2"],
    );
    assert.equal(stored.size, 0);
  } finally {
    resetSyncBlobIdbForTests();
    fakeIdb.restore();
  }
});

test("syncAllProviders builds provider-specific sync metadata from each provider base", async () => {
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const uploaded: Array<{ provider: CloudProvider; payload: SyncPayload }> = [];
  const baseByProvider = {
    webdav: payload("shared"),
    s3: payload("deleted-on-local"),
  } as Partial<Record<CloudProvider, SyncPayload>>;
  const localPayload = payload("shared");

  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 4, 400),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: null }),
      loadSyncBase: async (provider: CloudProvider) => baseByProvider[provider] ?? null,
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, outgoing: SyncPayload) => {
        uploaded.push({ provider, payload: outgoing });
        return { success: true, provider, action: "upload" as const, version: 4 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    await syncAllProvidersImpl.call(manager, localPayload);

    assert.equal(uploaded.length, 2);
    assert.deepEqual(uploaded.find((entry) => entry.provider === "webdav")?.payload.syncMeta?.deletions, []);
    assert.deepEqual(uploaded.find((entry) => entry.provider === "s3")?.payload.syncMeta?.deletions, [{
      entityType: "hosts",
      id: "deleted-on-local",
      deletedAt: uploaded.find((entry) => entry.provider === "s3")?.payload.syncMeta?.generatedAt,
      deviceId: "local-device",
    }]);
  } finally {
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncAllProviders upload-local override overwrites remote without decrypting when password differs", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 5, 500);
  const localPayload = payload("local-after-reinstall");
  const uploaded: Array<{ provider: CloudProvider; payload: SyncPayload }> = [];
  const encryptBaseVersions: number[] = [];
  let decryptCalls = 0;

  EncryptionService.decryptPayload = async () => {
    decryptCalls += 1;
    throw new Error("OperationError: unable to authenticate data");
  };
  EncryptionService.encryptPayload = async (
    outgoing: SyncPayload,
    _password: string,
    _deviceId: string,
    _deviceName: string,
    _appVersion: string,
    existingVersion?: number,
  ) => {
    encryptBaseVersions.push(existingVersion ?? 0);
    return {
      ...remoteFile("webdav", (existingVersion ?? 0) + 1, 600),
      payload: JSON.stringify(outgoing),
    };
  };

  try {
    const manager = {
      masterPassword: "new-master-password",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: false, connected: false, status: "disconnected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: true, remoteFile: checkedRemote }),
      loadSyncBase: async () => null,
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, _file: SyncedFile, outgoing: SyncPayload) => {
        uploaded.push({ provider, payload: outgoing });
        return { success: true, provider, action: "upload" as const, version: 6 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const conflicted = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(conflicted.get("webdav")?.success, false);
    assert.equal(conflicted.get("webdav")?.conflictDetected, true);
    assert.equal(conflicted.get("webdav")?.error, undefined);
    assert.equal(uploaded.length, 0);

    const forced = await syncAllProvidersImpl.call(manager, localPayload, {
      conflictActionOverride: "upload-local",
      overrideShrink: true,
    });
    assert.equal(forced.get("webdav")?.success, true);
    assert.equal(forced.get("webdav")?.action, "upload");
    assert.equal(uploaded.length, 1);
    assert.equal(uploaded[0]?.payload.hosts[0]?.id, "local-after-reinstall");
    // Keep-local under smartMerge must base on the conflicting remote version
    // (v5 → encrypted as v6), matching single-provider upload-local.
    assert.deepEqual(encryptBaseVersions, [5]);
    // Shrink-guard may attempt decrypt and ignore failure; merge path must not run.
    assert.ok(decryptCalls >= 1);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("an initialized but paused v2 replica cannot fall through to legacy provider writes", async () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  try {
    setConvergentSyncLocalConfig({ enabled: false, initialized: true });
    let adapterRequested = false;
    const manager = {
      state: {
        providers: {
          webdav: { provider: "webdav", status: "connected" },
        },
      },
      getConnectedAdapter: async () => {
        adapterRequested = true;
        throw new Error("legacy path must not run");
      },
    };

    const all = await syncAllProvidersImpl.call(manager, payload("local"));
    const one = await syncToProviderImpl.call(manager, "webdav", payload("local"));

    assert.equal(all.get("webdav")?.success, false);
    assert.match(all.get("webdav")?.error ?? "", /paused/i);
    assert.equal(one.success, false);
    assert.match(one.error ?? "", /paused/i);
    assert.equal(adapterRequested, false);
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("syncToProvider preserves a merged payload discovered by a non-target provider", () => {
  const mergedPayload = payload("remote-merged");
  const results = new Map<CloudProvider, SyncResult>([
    ["webdav", {
      success: false,
      provider: "webdav",
      action: "none",
      error: "webdav unavailable",
    }],
    ["s3", {
      success: true,
      provider: "s3",
      action: "merge",
      mergedPayload,
    }],
  ]);

  const selected = selectConvergentSyncToProviderResult("webdav", results);

  assert.equal(selected.success, false);
  assert.equal(selected.provider, "webdav");
  assert.equal(selected.error, "webdav unavailable");
  assert.equal(selected.mergedPayload, mergedPayload);
  assert.equal(selected.remoteFile, undefined);
});

test("syncAllProviders smart-merge strips device-bound enc:v1 secrets before upload", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const completeBlob = Buffer.alloc(31, 0);
  Buffer.from("v10", "utf8").copy(completeBlob, 0);
  const ENC = `enc:v1:${completeBlob.toString("base64")}`;
  const checkedRemote = remoteFile("webdav", 5, 500);
  const localPayload = {
    ...payload("shared"),
    hosts: [{
      ...payload("shared").hosts[0]!,
      password: "kept-secret",
    }],
  };
  const remotePoisoned: SyncPayload = {
    ...payload("shared"),
    hosts: [
      {
        ...payload("shared").hosts[0]!,
        label: "remote-label",
        password: ENC,
      },
    ],
  };
  const uploaded: SyncPayload[] = [];

  EncryptionService.decryptPayload = async () => remotePoisoned;
  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 6, 600),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: false, connected: false, status: "disconnected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 1,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: true, remoteFile: checkedRemote }),
      loadSyncBase: async () => ({
        ...payload("shared"),
        hosts: [{
          ...payload("shared").hosts[0]!,
          password: "kept-secret",
        }],
      }),
      uploadToProvider: async (
        _provider: CloudProvider,
        _adapter: unknown,
        _file: SyncedFile,
        outgoing: SyncPayload,
      ) => {
        uploaded.push(outgoing);
        return { success: true, provider: "webdav" as const, action: "upload" as const, version: 6 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(results.get("webdav")?.success, true);
    assert.equal(uploaded.length, 1);
    const sharedHost = uploaded[0]?.hosts.find((host) => host.id === "shared");
    assert.ok(sharedHost);
    // Local/base usable secret must survive; remote non-secret edits can still apply.
    assert.equal(sharedHost?.password, "kept-secret");
    assert.equal(sharedHost?.label, "remote-label");
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncAllProviders skips the upload when the payload already matches the provider remote", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 7, 700);
  const localPayload = payload("local");
  let storedBase = payload("local");
  let checkedRemotePayload = storedBase;
  let uploads = 0;
  let encryptCalls = 0;
  const encryptedPayloads: SyncPayload[] = [];
  const savedBases: SyncPayload[] = [];
  const anchored: SyncedFile[] = [];
  const connections: CloudProvider[] = [];

  EncryptionService.decryptPayload = async (file: SyncedFile) => {
    assert.equal(file, checkedRemote);
    return checkedRemotePayload;
  };
  EncryptionService.encryptPayload = async (outgoing: SyncPayload, _password: string,
    _deviceId: string, _deviceName: string, _appVersion: string, baseVersion: number) => {
    assert.equal(baseVersion, 7);
    encryptCalls += 1;
    encryptedPayloads.push(outgoing);
    return remoteFile("webdav", 8, 800);
  };

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 4 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: false, connected: false, status: "disconnected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 3,
        remoteVersion: 3,
        remoteUpdatedAt: 700,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider, resourceId: "resource-7" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => storedBase,
      saveSyncBase: async (incoming: SyncPayload) => {
        savedBases.push(incoming);
        storedBase = incoming;
      },
      saveSyncAnchor: async (_provider: CloudProvider, file: SyncedFile) => {
        anchored.push(file);
      },
      saveProviderConnection: async (provider: CloudProvider) => {
        connections.push(provider);
      },
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const, version: 8 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);

    assert.equal(results.get("webdav")?.success, true);
    assert.equal(results.get("webdav")?.action, "none");
    assert.equal(results.get("webdav")?.version, 7);
    assert.equal(uploads, 0);
    assert.equal(encryptCalls, 0);
    // Base and anchor are already current; the anchor still advances so the
    // observation stays committed.
    assert.deepEqual(savedBases, []);
    assert.deepEqual(anchored, [checkedRemote]);
    assert.deepEqual(connections, ["webdav"]);
    assert.equal(manager.state.syncState, "IDLE");
    assert.equal(Reflect.get(manager.state.providers.webdav, "lastSyncVersion"), 7);
    assert.equal(Reflect.get(manager.state.providers.webdav, "resourceId"), "resource-7");
    assert.equal(manager.providerDecryptSeq.webdav, 5);
    assert.equal(manager.state.localVersion, 7);

    // A remote learned a deletion elsewhere while this device's base still
    // has the same materialized data. Its newer base must be kept locally.
    checkedRemotePayload = withSyncReliabilityMeta(
      storedBase,
      payloadWithHosts(["local", "deleted"]),
      { deviceId: "other-device", now: 800 },
    );
    const metadataOnlyResult = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(metadataOnlyResult.get("webdav")?.action, "none");
    assert.deepEqual(savedBases, [checkedRemotePayload]);
    assert.equal(uploads, 0);

    const editedPayload = payloadWithHosts(["local", "new"]);
    const editedResult = await syncAllProvidersImpl.call(manager, editedPayload);
    assert.equal(editedResult.get("webdav")?.action, "upload");
    assert.deepEqual(
      encryptedPayloads[0]?.syncMeta?.deletions.map(({ entityType, id }) => [entityType, id]),
      [["hosts", "deleted"]],
    );
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("manual provider sync accepts identical remote and an identical merge without uploading", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 7, 700);
  const base = payload("local");
  let remote = base;
  let conflict = false;
  let uploads = 0;
  let encrypts = 0;
  const notifiedStates: string[] = [];
  EncryptionService.decryptPayload = async () => remote;
  EncryptionService.encryptPayload = async () => {
    encrypts += 1;
    return remoteFile("webdav", 8, 800);
  };
  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: { webdav: { enabled: true, connected: true, status: "connected" } },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 6,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict, remoteFile: checkedRemote }),
      loadSyncBase: async () => base,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => { notifiedStates.push(manager.state.syncState); },
    };
    const unchanged = await syncToProviderImpl.call(manager, "webdav", base);
    assert.equal(unchanged.action, "none");
    assert.equal(unchanged.version, 7);
    assert.equal(notifiedStates.at(-1), "IDLE");

    conflict = true;
    remote = payloadWithHosts(["local", "remote-only"]);
    const merged = await syncToProviderImpl.call(manager, "webdav", base);
    assert.equal(merged.action, "merge");
    assert.equal(merged.version, 7);
    assert.deepEqual(merged.mergedPayload?.hosts.map((host) => host.id), ["local", "remote-only"]);
    assert.equal(uploads, 0);
    assert.equal(encrypts, 0);
    assert.equal(notifiedStates.at(-1), "IDLE");
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("no-op sync snapshots provider identity after startup secrets finish decrypting", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const localPayload = payload("local");
  EncryptionService.decryptPayload = async () => localPayload;
  try {
    let uploads = 0;
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected", config: { token: "sealed" } },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 7,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => {
        manager.state.providers.webdav.config.token = "plain";
        return { provider: "webdav" };
      },
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: remoteFile("webdav", 7, 700) }),
      loadSyncBase: async () => localPayload,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };
    const result = (await syncAllProvidersImpl.call(manager, localPayload)).get("webdav");
    assert.equal(result?.success, true);
    assert.equal(result?.action, "none");
    assert.equal(uploads, 0);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
  }
});

test("no-op sync stops when the vault locks during persistence", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const localPayload = payload("local");
  const checkedRemotePayload = withSyncReliabilityMeta(
    localPayload,
    payloadWithHosts(["local", "deleted"]),
    { deviceId: "remote-device", now: 700 },
  );
  const checkedRemote = remoteFile("webdav", 7, 700);
  EncryptionService.decryptPayload = async () => checkedRemotePayload;

  try {
    for (const lockDuring of ["base", "anchor", "connection"] as const) {
      let generation = 0;
      let uploads = 0;
      const completed: string[] = [];
      const connected: string[] = [];
      const manager = {
        masterPassword: "pw",
        adapters: new Map(),
        providerDecryptSeq: { webdav: 0 },
        state: {
          securityState: "UNLOCKED",
          providers: {
            webdav: { enabled: true, connected: true, status: "connected" },
          },
          lastError: null,
          syncState: "IDLE",
          syncStrategy: "smartMerge",
          localVersion: 2,
          remoteVersion: 2,
          deviceId: "local-device",
          deviceName: "Local",
        },
        getSyncSecurityGeneration: () => generation,
        assertSyncSecurityGeneration: (expected: number) => {
          if (generation !== expected) throw new Error("Sync cancelled because master key changed");
        },
        getConnectedAdapter: async () => ({ provider: "webdav" }),
        updateProviderStatus: (_provider: CloudProvider, status: string) => {
          if (status === "connected") connected.push(status);
        },
        emit: (event: { type: string }) => {
          if (event.type === "SYNC_COMPLETED") completed.push(event.type);
        },
        checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
        loadSyncBase: async () => localPayload,
        saveSyncBase: async () => {
          if (lockDuring === "base") {
            generation += 1;
            manager.state.securityState = "LOCKED";
          }
        },
        saveSyncAnchor: async () => {
          if (lockDuring === "anchor") {
            generation += 1;
            manager.state.securityState = "LOCKED";
          }
        },
        saveProviderConnection: async () => {
          if (lockDuring === "connection") {
            generation += 1;
            manager.state.securityState = "LOCKED";
          }
        },
        saveSyncConfig: () => {},
        uploadToProvider: async () => {
          uploads += 1;
          return { success: true, provider: "webdav" as const, action: "upload" as const };
        },
        exitBlockedState: () => {},
        notifyStateChange: () => {},
      };

      await assert.rejects(
        () => syncAllProvidersImpl.call(manager, localPayload),
        /master key changed/,
      );
      assert.equal(manager.state.localVersion, 2, lockDuring);
      assert.equal(manager.state.remoteVersion, 2, lockDuring);
      assert.equal(uploads, 0, lockDuring);
      assert.deepEqual(completed, [], lockDuring);
      assert.deepEqual(connected, [], lockDuring);
    }
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
  }
});

test("no-op sync does not persist stale credentials after a concurrent provider write", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const localPayload = payload("local");
  const checkedRemote = remoteFile("webdav", 7, 700);
  EncryptionService.decryptPayload = async () => localPayload;

  try {
    for (const raceAt of ["stored", "storedResource", "storage", "anchor", "connection"] as const) {
      let saveCalls = 0;
      let anchorWrites = 0;
      let uploads = 0;
      let storedToken = raceAt === "stored" ? "fresh" : "old";
      const storedResourceId = raceAt === "storedResource" ? "resource-new" : "resource-old";
      const manager = {
        masterPassword: "pw",
        adapters: new Map(),
        providerDecryptSeq: { webdav: 0 },
        providerWriteSeq: { webdav: raceAt === "stored" ? 1 : 0 },
        state: {
          securityState: "UNLOCKED",
          providers: {
            webdav: {
              enabled: true, connected: true, status: "connected",
              tokens: { accessToken: "old" },
              resourceId: "resource-old",
            },
          },
          lastError: null,
          syncState: "IDLE",
          syncStrategy: "smartMerge",
          localVersion: 7,
          deviceId: "local-device",
          deviceName: "Local",
        },
        getConnectedAdapter: async () => ({ provider: "webdav" }),
        updateProviderStatus: () => {},
        emit: () => {},
        checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
        loadProviderConnection: () => ({
          ...manager.state.providers.webdav,
          tokens: { accessToken: storedToken },
          resourceId: storedResourceId,
        }),
        loadSyncBase: async () => localPayload,
        saveSyncBase: async () => {},
        saveSyncAnchor: async (_provider: CloudProvider, _file: SyncedFile,
          _resourceId: string | null, assertCanPersist?: () => void) => {
          if (raceAt === "storage") storedToken = "fresh";
          if (raceAt === "anchor") {
            manager.providerWriteSeq.webdav += 1;
            manager.providerDecryptSeq.webdav += 1;
          }
          assertCanPersist?.();
          anchorWrites += 1;
        },
        saveProviderConnection: async (_provider: CloudProvider, _connection: unknown,
          _authAttemptId?: number, assertCanPersist?: () => void,
          preserveStoredSecrets?: boolean) => {
          assert.equal(preserveStoredSecrets, true);
          saveCalls += 1;
          manager.providerWriteSeq.webdav += 1;
          assertCanPersist?.();
          if (raceAt === "connection") {
            manager.providerWriteSeq.webdav += 1;
            manager.providerDecryptSeq.webdav += 1;
            manager.state.providers.webdav.tokens = { accessToken: "fresh" };
          }
        },
        saveSyncConfig: () => {},
        uploadToProvider: async () => {
          uploads += 1;
          return { success: true, provider: "webdav" as const, action: "upload" as const };
        },
        exitBlockedState: () => {},
        notifyStateChange: () => {},
      };

      const result = (await syncAllProvidersImpl.call(manager, localPayload)).get("webdav");
      const sameResourceTokenRefresh = raceAt === "storage";
      assert.equal(result?.success, sameResourceTokenRefresh, `${raceAt}: ${result?.error ?? "no error"}`);
      if (sameResourceTokenRefresh) {
        assert.equal(result?.action, "none");
        assert.equal(storedToken, "fresh");
      } else {
        assert.match(result?.error ?? "", /Provider connection changed/, raceAt);
      }
      assert.equal(saveCalls, raceAt === "connection" || sameResourceTokenRefresh ? 1 : 0, raceAt);
      assert.equal(anchorWrites, raceAt === "connection" || sameResourceTokenRefresh ? 1 : 0, raceAt);
      assert.equal(uploads, 0, raceAt);
      assert.equal(manager.state.providers.webdav.status,
        sameResourceTokenRefresh ? "connected" : "error", raceAt);
      assert.equal(manager.providerDecryptSeq.webdav,
        raceAt === "connection" ? 2 : raceAt === "anchor" || sameResourceTokenRefresh ? 1 : 0,
        raceAt);
      if (raceAt === "connection") {
        assert.equal(manager.state.providers.webdav.tokens.accessToken, "fresh");
      }
    }
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
  }
});

test("no-op sync accepts its own token refresh during the remote check", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const localPayload = payload("local");
  const checkedRemote = remoteFile("webdav", 7, 700);
  let storedConnection = {
    provider: "webdav" as const,
    status: "connected" as const,
    tokens: { accessToken: "old" },
    resourceId: "resource-7",
  };
  let uploads = 0;
  EncryptionService.decryptPayload = async () => localPayload;

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      providerWriteSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: {
            enabled: true, connected: true, ...storedConnection,
          },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 7,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav", resourceId: "resource-7" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => {
        manager.state.providers.webdav.tokens = { accessToken: "fresh" };
        void manager.saveProviderConnection("webdav", manager.state.providers.webdav);
        return { conflict: false, remoteFile: checkedRemote };
      },
      loadProviderConnection: () => storedConnection,
      saveToStorage: (_key: string, connection: typeof storedConnection) => {
        storedConnection = connection;
        return true;
      },
      saveProviderConnection: async (provider: CloudProvider,
        connection: typeof storedConnection, _authAttemptId?: number,
        assertCanPersist?: () => void) => saveProviderConnectionImpl.call(
          manager, provider, connection, undefined, assertCanPersist,
        ),
      loadSyncBase: async () => localPayload,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const result = (await syncAllProvidersImpl.call(manager, localPayload)).get("webdav");
    assert.equal(result?.success, true);
    assert.equal(result?.action, "none");
    assert.equal(uploads, 0);
    assert.equal(storedConnection.tokens.accessToken, "fresh");
    assert.equal(manager.state.providers.webdav.tokens.accessToken, "fresh");
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
  }
});

test("peer no-op metadata updates do not fail an identical provider sync", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const localPayload = payload("local");
  let storedConnection = {
    provider: "webdav" as const,
    status: "connected" as const,
    tokens: { accessToken: "same" },
    resourceId: "resource-7",
    lastSyncVersion: 7,
  };
  let saves = 0;
  let uploads = 0;
  EncryptionService.decryptPayload = async () => localPayload;

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      providerWriteSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: { webdav: { enabled: true, connected: true, ...storedConnection } },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 7,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav", resourceId: "resource-7" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({
        conflict: false,
        remoteFile: remoteFile("webdav", 7, 700),
      }),
      loadProviderConnection: () => storedConnection,
      loadSyncBase: async () => localPayload,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {
        storedConnection = { ...storedConnection, lastSyncVersion: 8 };
      },
      saveProviderConnection: async () => {
        saves += 1;
        manager.providerWriteSeq.webdav += 1;
      },
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const result = (await syncAllProvidersImpl.call(manager, localPayload)).get("webdav");
    assert.equal(result?.success, true);
    assert.equal(result?.action, "none");
    assert.equal(saves, 1);
    assert.equal(uploads, 0);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
  }
});

test("no-op sync does not upload when saving a newer remote base fails", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const localPayload = payload("local");
  const checkedRemotePayload = withSyncReliabilityMeta(
    localPayload,
    payloadWithHosts(["local", "deleted"]),
    { deviceId: "remote-device", now: 700 },
  );
  const checkedRemote = remoteFile("webdav", 7, 700);
  let uploads = 0;
  EncryptionService.decryptPayload = async () => checkedRemotePayload;
  EncryptionService.encryptPayload = async () => remoteFile("webdav", 8, 800);

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: { webdav: { enabled: true, connected: true, status: "connected" } },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 7,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => localPayload,
      saveSyncBase: async () => { throw new Error("storage full"); },
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(uploads, 0);
    assert.equal(results.get("webdav")?.success, false);
    assert.match(results.get("webdav")?.error ?? "", /storage full/);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncAllProviders uploads missing deletion records, then skips once the remote has them", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const localPayload = payload("kept");
  const oldBase = payloadWithHosts(["kept", "deleted"]);
  let checkedRemote = remoteFile("webdav", 7, 700);
  let checkedRemotePayload = payload("kept");
  let uploads = 0;

  EncryptionService.decryptPayload = async () => checkedRemotePayload;
  EncryptionService.encryptPayload = async (outgoing: SyncPayload, _password: string,
    _deviceId: string, _deviceName: string, _appVersion: string, baseVersion: number) => {
    checkedRemotePayload = outgoing;
    checkedRemote = remoteFile("webdav", baseVersion + 1, 800);
    return checkedRemote;
  };

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 7,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => oldBase,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const first = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(first.get("webdav")?.action, "upload");
    assert.deepEqual(
      checkedRemotePayload.syncMeta?.deletions.map(({ entityType, id }) => [entityType, id]),
      [["hosts", "deleted"]],
    );
    assert.equal(uploads, 1);

    const second = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(second.get("webdav")?.action, "none");
    assert.equal(uploads, 1);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncAllProviders skips an identical remote even when its version is behind another provider", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const checkedRemote = remoteFile("webdav", 3, 300);
  const localPayload = payload("local");
  let uploads = 0;

  EncryptionService.decryptPayload = async () => payload("local");
  EncryptionService.encryptPayload = async (outgoing: SyncPayload) => ({
    ...remoteFile("webdav", 11, 1100),
    payload: JSON.stringify(outgoing),
  });

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: false, connected: false, status: "disconnected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 10,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({ conflict: false, remoteFile: checkedRemote }),
      loadSyncBase: async () => payload("local"),
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async () => {
        uploads += 1;
        return { success: true, provider: "webdav" as const, action: "upload" as const, version: 11 };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const results = await syncAllProvidersImpl.call(manager, localPayload);

    assert.equal(uploads, 0);
    assert.equal(results.get("webdav")?.action, "none");
    assert.equal(results.get("webdav")?.version, 3);
    assert.equal(manager.state.localVersion, 10);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("download-remote round trip skips its source but updates a stale peer", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const downloadedPayload = payload("downloaded");
  const remotes = {
    webdav: remoteFile("webdav", 4, 400),
    s3: remoteFile("s3", 3, 300),
  };
  const uploads: CloudProvider[] = [];
  const anchors: CloudProvider[] = [];

  EncryptionService.decryptPayload = async (file: SyncedFile) =>
    file === remotes.webdav ? downloadedPayload : payload("old-peer");
  EncryptionService.encryptPayload = async (_outgoing: SyncPayload, _password: string,
    _deviceId: string, _deviceName: string, _appVersion: string, baseVersion: number) =>
    remoteFile("s3", baseVersion + 1, 500);

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0, s3: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 4,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async (provider: "webdav" | "s3") => ({
        conflict: false,
        remoteFile: remotes[provider],
      }),
      loadSyncBase: async () => downloadedPayload,
      saveSyncBase: async () => {},
      saveSyncAnchor: async (provider: CloudProvider) => { anchors.push(provider); },
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, file: SyncedFile) => {
        uploads.push(provider);
        return { success: true, provider, action: "upload" as const, version: file.meta.version };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    // useAutoSync has just downloaded and committed the WebDAV file, then
    // calls this ordinary provider sync with upload-local to update its peers.
    const results = await syncAllProvidersImpl.call(manager, downloadedPayload, {
      conflictActionOverride: "upload-local",
    });

    assert.equal(results.get("webdav")?.action, "none");
    assert.equal(results.get("s3")?.action, "upload");
    assert.deepEqual(uploads, ["s3"]);
    assert.deepEqual(anchors, ["webdav"]);
    assert.equal(results.get("s3")?.version, 5);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("syncAllProviders leaves two converged providers idle across repeated cycles", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const localPayload = payload("local");
  const remotes = {
    webdav: remoteFile("webdav", 10, 1000),
    s3: remoteFile("s3", 7, 700),
  };
  let uploads = 0;

  EncryptionService.decryptPayload = async (file: SyncedFile) =>
    file === remotes.webdav ? localPayload : payload("old-s3");
  EncryptionService.encryptPayload = async (_outgoing: SyncPayload, _password: string,
    _deviceId: string, _deviceName: string, _appVersion: string, baseVersion: number) =>
    remoteFile("s3", baseVersion + 1, 1100);

  try {
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0, s3: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: {
          webdav: { enabled: true, connected: true, status: "connected" },
          s3: { enabled: true, connected: true, status: "connected" },
        },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 10,
        deviceId: "local-device",
        deviceName: "Local",
      },
      getConnectedAdapter: async (provider: CloudProvider) => ({ provider }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async (provider: "webdav" | "s3") => ({
        conflict: false,
        remoteFile: remotes[provider],
      }),
      loadSyncBase: async () => localPayload,
      saveSyncBase: async () => {},
      saveSyncAnchor: async () => {},
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown, file: SyncedFile) => {
        uploads += 1;
        remotes[provider as "webdav" | "s3"] = file;
        manager.state.localVersion = file.meta.version;
        return { success: true, provider, action: "upload" as const, version: file.meta.version };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };

    const first = await syncAllProvidersImpl.call(manager, localPayload);
    assert.equal(first.get("webdav")?.action, "none");
    assert.equal(first.get("s3")?.action, "upload");
    assert.equal(uploads, 1);
    assert.equal(manager.state.localVersion, 11);

    EncryptionService.decryptPayload = async () => localPayload;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      const result = await syncAllProvidersImpl.call(manager, localPayload);
      assert.equal(result.get("webdav")?.action, "none");
      assert.equal(result.get("s3")?.action, "none");
    }
    assert.equal(uploads, 1);
    assert.equal(manager.state.localVersion, 11);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});

test("two devices sharing one remote stop exchanging idle revisions and still propagate edits", async () => {
  const originalDecryptPayload = EncryptionService.decryptPayload;
  const originalEncryptPayload = EncryptionService.encryptPayload;
  const initialPayload = payload("shared");
  let cloudFile = { ...remoteFile("webdav", 3, 300), payload: JSON.stringify(initialPayload) };
  const uploads: string[] = [];

  EncryptionService.decryptPayload = async (file: SyncedFile) => JSON.parse(file.payload) as SyncPayload;
  EncryptionService.encryptPayload = async (outgoing: SyncPayload, _password: string,
    deviceId: string, _deviceName: string, _appVersion: string, baseVersion: number) => ({
    ...remoteFile("webdav", baseVersion + 1, (baseVersion + 1) * 100),
    payload: JSON.stringify(outgoing),
    meta: {
      ...remoteFile("webdav", baseVersion + 1, (baseVersion + 1) * 100).meta,
      deviceId,
    },
  });

  const createDevice = (deviceId: string) => {
    let localPayload = initialPayload;
    let storedBase = initialPayload;
    let anchoredVersion = 3;
    const manager = {
      masterPassword: "pw",
      adapters: new Map(),
      providerDecryptSeq: { webdav: 0 },
      state: {
        securityState: "UNLOCKED",
        providers: { webdav: { enabled: true, connected: true, status: "connected" } },
        lastError: null,
        syncState: "IDLE",
        syncStrategy: "smartMerge",
        localVersion: 3,
        deviceId,
        deviceName: deviceId,
      },
      getConnectedAdapter: async () => ({ provider: "webdav" }),
      updateProviderStatus: () => {},
      emit: () => {},
      checkProviderConflict: async () => ({
        conflict: cloudFile.meta.version !== anchoredVersion,
        remoteFile: cloudFile,
      }),
      loadSyncBase: async () => storedBase,
      saveSyncBase: async (incoming: SyncPayload) => { storedBase = incoming; },
      saveSyncAnchor: async (_provider: CloudProvider, file: SyncedFile) => {
        anchoredVersion = file.meta.version;
      },
      saveProviderConnection: async () => {},
      saveSyncConfig: () => {},
      uploadToProvider: async (provider: CloudProvider, _adapter: unknown,
        file: SyncedFile, outgoing: SyncPayload) => {
        uploads.push(deviceId);
        cloudFile = file;
        storedBase = outgoing;
        anchoredVersion = file.meta.version;
        manager.state.localVersion = file.meta.version;
        return { success: true, provider, action: "upload" as const, version: file.meta.version };
      },
      exitBlockedState: () => {},
      notifyStateChange: () => {},
    };
    return {
      setPayload: (incoming: SyncPayload) => { localPayload = incoming; },
      payload: () => localPayload,
      sync: async () => {
        const result = (await syncAllProvidersImpl.call(manager, localPayload)).get("webdav");
        assert.equal(result?.success, true);
        if (result?.mergedPayload) localPayload = result.mergedPayload;
        return result;
      },
    };
  };

  try {
    const deviceA = createDevice("device-A");
    const deviceB = createDevice("device-B");

    deviceA.setPayload(payloadWithHosts(["shared", "from-A"]));
    assert.equal((await deviceA.sync())?.action, "upload");
    assert.equal(cloudFile.meta.version, 4);
    assert.equal((await deviceB.sync())?.action, "merge");
    assert.deepEqual(deviceB.payload().hosts.map(({ id }) => id), ["shared", "from-A"]);

    for (let cycle = 0; cycle < 3; cycle += 1) {
      assert.equal((await deviceA.sync())?.action, "none");
      assert.equal((await deviceB.sync())?.action, "none");
    }
    assert.deepEqual(uploads, ["device-A"]);
    assert.equal(cloudFile.meta.version, 4);

    deviceB.setPayload(payloadWithHosts(["shared", "from-A", "from-B"]));
    assert.equal((await deviceB.sync())?.action, "upload");
    assert.equal((await deviceA.sync())?.action, "merge");
    assert.deepEqual(deviceA.payload().hosts.map(({ id }) => id), ["shared", "from-A", "from-B"]);
    assert.equal((await deviceB.sync())?.action, "none");
    assert.equal((await deviceA.sync())?.action, "none");
    assert.deepEqual(uploads, ["device-A", "device-B"]);
    assert.equal(cloudFile.meta.version, 5);
  } finally {
    EncryptionService.decryptPayload = originalDecryptPayload;
    EncryptionService.encryptPayload = originalEncryptPayload;
  }
});
