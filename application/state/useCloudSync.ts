/**
 * useCloudSync - React Hook for Cloud Sync State Management
 * 
 * Provides a complete React interface to the CloudSyncManager.
 * Handles security state machine, provider connections, and sync operations.
 * Uses useSyncExternalStore for real-time state synchronization across all components.
 */

import { useCloudSyncAutoUnlock } from './useCloudSyncAutoUnlock';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  type CloudProvider,
  type SecurityState,
  type SyncState,
  type ProviderConnection,
  type ConflictInfo,
  type ConflictResolution,
  type RemoteSyncPayload,
  type SyncedFile,
  type SyncPayload,
  type SyncResult,
  type SyncHistoryEntry,
  type ConvergentFieldConflict,
  type WebDAVConfig,
  type S3Config,
  formatLastSync,
  getSyncDotColor,
  isProviderReadyForSync,
} from '../../domain/sync';
import type { CloudSyncStrategy } from '../../domain/syncStrategy';
import { LOCAL_STORAGE_ADAPTER_CHANGED_EVENT, localStorageAdapter } from '../../infrastructure/persistence/localStorageAdapter';
import { STORAGE_KEY_CLOUD_SYNC_AI_SESSIONS } from '../../infrastructure/config/storageKeys';
import type { CloudSyncConflictAction } from '../../domain/syncStrategy';
import {
  getCloudSyncManager,
  type SyncManagerState,
  type SyncEventCallback,
} from '../../infrastructure/services/CloudSyncManager';
import type { ShrinkFinding } from '../../domain/syncGuards';
import { netcattyBridge } from '../../infrastructure/services/netcattyBridge';
import {
  getConvergentSyncLocalConfig,
  getConvergentSyncLocalConfigSnapshot,
  pauseConvergentSync,
  refreshConvergentSyncLocalConfigSnapshot,
  setConvergentSyncLocalConfig,
  subscribeConvergentSyncLocalConfig,
  type ConvergentSyncLocalConfig,
} from '../../infrastructure/services/convergentSyncConfig';

// ============================================================================
// Types
// ============================================================================

type ConvergentPayloadApplier = (
  payload: SyncPayload,
  commitReplica: () => Promise<void>,
) => Promise<void>;

interface CloudSyncRunOptions {
  overrideShrink?: boolean;
  conflictActionOverride?: CloudSyncConflictAction;
  applyConvergentPayload?: ConvergentPayloadApplier;
  signal?: AbortSignal;
  /** One-shot manual sync: skip convergent fan-out (single-provider only). */
  forceSingleProvider?: boolean;
}

export interface CloudSyncHook {
  // State
  securityState: SecurityState;
  syncState: SyncState;
  isUnlocked: boolean;
  isSyncing: boolean;
  providers: Record<CloudProvider, ProviderConnection>;
  currentConflict: ConflictInfo | null;
  lastError: string | null;
  deviceName: string;
  autoSyncEnabled: boolean;
  autoSyncInterval: number;
  syncStrategy: CloudSyncStrategy;
  localVersion: number;
  localUpdatedAt: number;
  remoteVersion: number;
  remoteUpdatedAt: number;
  syncHistory: SyncHistoryEntry[];
  pendingLocalSync: boolean;
  convergentConflicts: ConvergentFieldConflict[];
  convergentSyncConfig: ConvergentSyncLocalConfig;
  
  // Computed
  hasAnyConnectedProvider: boolean;
  connectedProviderCount: number;
  overallSyncStatus: 'none' | 'synced' | 'syncing' | 'error' | 'conflict' | 'blocked';
  
  // Master Key Actions
  setupMasterKey: (password: string, confirmPassword: string) => Promise<void>;
  unlock: (password: string) => Promise<boolean>;
  lock: () => void;
  changeMasterKey: (oldPassword: string, newPassword: string) => Promise<boolean>;
  verifyPassword: (password: string) => Promise<boolean>;
  
  // Provider Actions
  connectWebDAV: (config: WebDAVConfig) => Promise<void>;
  connectS3: (config: S3Config) => Promise<void>;
  disconnectProvider: (provider: CloudProvider) => Promise<void>;
  resetProviderStatus: (provider: CloudProvider) => void;

  // Sync Actions
  syncNow: (payload: SyncPayload, opts?: CloudSyncRunOptions) => Promise<Map<CloudProvider, SyncResult>>;
  syncToProvider: (
    provider: CloudProvider,
    payload: SyncPayload,
    opts?: Pick<CloudSyncRunOptions, 'overrideShrink' | 'applyConvergentPayload' | 'signal' | 'forceSingleProvider'>,
  ) => Promise<SyncResult>;
  downloadFromProvider: (provider: CloudProvider) => Promise<RemoteSyncPayload | null>;
  commitRemoteInspection: (provider: CloudProvider, remoteFile: SyncedFile, payload: SyncPayload, opts?: { recordDownload?: boolean }) => Promise<void>;
  resolveConflict: (resolution: ConflictResolution) => Promise<RemoteSyncPayload | null>;
  resolveConvergentConflict: (
    addressKey: string,
    candidateDot: string,
    applyPayload: (
      payload: SyncPayload,
      commitReplica: () => Promise<void>,
    ) => Promise<void>,
  ) => Promise<{ payload: SyncPayload; results: Map<CloudProvider, SyncResult> }>;
  downgradeConvergentSync: (
    confirmed: boolean,
    buildLocalPayload: () => SyncPayload | Promise<SyncPayload>,
    applyPayload: (
      payload: SyncPayload,
      commitReplica: () => Promise<void>,
    ) => Promise<void>,
  ) => Promise<Map<CloudProvider, SyncResult>>;

  // Settings
  setAutoSync: (enabled: boolean, intervalMinutes?: number) => void;
  setDeviceName: (name: string) => void;
  setSyncStrategy: (strategy: CloudSyncStrategy) => void;
  /** Whether AI chat sessions are included in cloud sync payloads (opt-in). */
  aiSessionsSyncEnabled: boolean;
  setAiSessionsSyncEnabled: (enabled: boolean) => Promise<void>;
  setConvergentSyncEnabled: (enabled: boolean) => ConvergentSyncLocalConfig;
  refreshConvergentSyncConfig: () => ConvergentSyncLocalConfig;

  // Local Data Reset
  resetLocalVersion: () => void;

  // Utilities
  formatLastSync: (timestamp?: number) => string;
  getProviderDotColor: (provider: CloudProvider) => string;
  refresh: () => void;

  // Event subscription (for non-state events like SYNC_BLOCKED_SHRINK)
  subscribeToEvents: (callback: SyncEventCallback) => () => void;

  // Shrink-block state query (for banner hydration on mount)
  getShrinkBlockedFinding: () => Extract<ShrinkFinding, { suspicious: true }> | null;
}

// ============================================================================
// Hook Implementation
// ============================================================================

// Singleton manager instance
const manager = getCloudSyncManager();

// Subscribe function for useSyncExternalStore
const subscribe = (callback: () => void) => {
  return manager.subscribeToStateChanges(callback);
};

// Get snapshot function for useSyncExternalStore
const getSnapshot = (): SyncManagerState => {
  return manager.getState();
};

function readAiSessionsSyncEnabled(): boolean {
  return localStorageAdapter.read<{ enabled?: boolean }>(STORAGE_KEY_CLOUD_SYNC_AI_SESSIONS)?.enabled === true;
}

function subscribeAiSessionsSyncEnabled(listener: () => void): () => void {
  const storage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY_CLOUD_SYNC_AI_SESSIONS || event.key === null) listener();
  };
  const local = (event: Event) => {
    if ((event as CustomEvent<{ key?: string }>).detail?.key === STORAGE_KEY_CLOUD_SYNC_AI_SESSIONS) listener();
  };
  window.addEventListener('storage', storage);
  window.addEventListener(LOCAL_STORAGE_ADAPTER_CHANGED_EVENT, local);
  return () => {
    window.removeEventListener('storage', storage);
    window.removeEventListener(LOCAL_STORAGE_ADAPTER_CHANGED_EVENT, local);
  };
}

export const useCloudSync = (): CloudSyncHook => {
  // Use useSyncExternalStore for real-time state sync across all components
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const convergentSyncConfig = useSyncExternalStore(
    subscribeConvergentSyncLocalConfig,
    getConvergentSyncLocalConfigSnapshot,
    getConvergentSyncLocalConfigSnapshot,
  );

  useCloudSyncAutoUnlock({
    securityState: state.securityState,
    masterKeyIdentity: state.masterKeyConfig
      ? JSON.stringify(state.masterKeyConfig)
      : null,
    manager,
    bridge: netcattyBridge.get(),
  });

  useEffect(() => {
    if (state.securityState !== 'UNLOCKED') return;
    if (!getConvergentSyncLocalConfig().initialized) return;
    void manager.refreshConvergentConflicts().catch(() => {
      // A missing/corrupt replica is surfaced by the next explicit sync.
    });
  }, [state.securityState]);

  // ========== Computed Values ==========
  
  const hasAnyConnectedProvider = useMemo(() => {
    return (Object.values(state.providers) as ProviderConnection[]).some(
      (p) => isProviderReadyForSync(p)
    );
  }, [state.providers]);
  
  const connectedProviderCount = useMemo(() => {
    return (Object.values(state.providers) as ProviderConnection[]).filter(
      (p) => isProviderReadyForSync(p)
    ).length;
  }, [state.providers]);
  
  const overallSyncStatus = useMemo((): 'none' | 'synced' | 'syncing' | 'error' | 'conflict' | 'blocked' => {
    if (state.syncState === 'BLOCKED') return 'blocked';
    if (state.syncState === 'CONFLICT') return 'conflict';
    if (state.syncState === 'ERROR') return 'error';
    if (state.syncState === 'SYNCING') return 'syncing';
    
    const statuses = (Object.values(state.providers) as ProviderConnection[]).map(p => p.status);
    if (statuses.some(s => s === 'syncing')) return 'syncing';
    if (statuses.some(s => s === 'error')) return 'error';
    if (statuses.some(s => s === 'connected')) return 'synced';
    
    return 'none';
  }, [state.syncState, state.providers]);
  
  // ========== Master Key Actions ==========
  // Note: No need for setState calls - useSyncExternalStore automatically updates
  // when manager emits events and calls notifyStateChange()
  
  const setupMasterKey = useCallback(async (password: string, confirmPassword: string) => {
    if (password !== confirmPassword) {
      throw new Error('Passwords do not match');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }
    await manager.setupMasterKey(password);
    void netcattyBridge.get()?.cloudSyncSetSessionPassword?.(password);
  }, []);
  
  const unlock = useCallback(async (password: string): Promise<boolean> => {
    const ok = await manager.unlock(password);
    if (ok) {
      void netcattyBridge.get()?.cloudSyncSetSessionPassword?.(password);
    }
    return ok;
  }, []);
  
  const lock = useCallback(() => {
    void netcattyBridge.get()?.cloudSyncClearSessionPassword?.();
    manager.lock();
  }, []);
  
  const changeMasterKey = useCallback(async (
    oldPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    const ok = await manager.changeMasterKey(oldPassword, newPassword);
    if (ok) {
      void netcattyBridge.get()?.cloudSyncSetSessionPassword?.(newPassword);
    }
    return ok;
  }, []);
  
  const verifyPassword = useCallback(async (password: string): Promise<boolean> => {
    return manager.verifyPassword(password);
  }, []);
  
  // ========== Provider Actions ==========
  
  const disconnectProvider = useCallback(async (provider: CloudProvider): Promise<void> => {
    await manager.disconnectProvider(provider);
  }, []);

  const resetProviderStatus = useCallback((provider: CloudProvider): void => {
    manager.resetProviderStatus(provider);
  }, []);

  const connectWebDAV = useCallback(async (config: WebDAVConfig): Promise<void> => {
    await manager.connectConfigProvider('webdav', config);
  }, []);

  const connectS3 = useCallback(async (config: S3Config): Promise<void> => {
    await manager.connectConfigProvider('s3', config);
  }, []);

  // ========== Settings ==========
  
  const setAutoSync = useCallback((enabled: boolean, intervalMinutes?: number) => {
    manager.setAutoSync(enabled, intervalMinutes);
  }, []);
  
  const setDeviceName = useCallback((name: string) => {
    manager.setDeviceName(name);
  }, []);

  const aiSessionsSyncEnabled = useSyncExternalStore(
    subscribeAiSessionsSyncEnabled, readAiSessionsSyncEnabled, readAiSessionsSyncEnabled,
  );
  const setAiSessionsSyncEnabled = useCallback(async (enabled: boolean) => {
    const { setAiSessionsSyncPreference } = await import('../syncPayload');
    await setAiSessionsSyncPreference(enabled, async () => {
      const providers = Object.entries(manager.getAllProviders())
        .filter(([, connection]) => isProviderReadyForSync(connection));
      const remotes = await Promise.all(providers.map(([provider]) => manager.downloadFromProvider(provider as CloudProvider)));
      return remotes.filter((remote) => remote !== null).map((remote) => remote.payload);
    }, manager.getState().syncStrategy === 'smartMergePreserve');
  }, []);

  const setSyncStrategy = useCallback((strategy: CloudSyncStrategy) => {
    manager.setSyncStrategy(strategy);
  }, []);
  
  // ========== Utilities ==========
  
  const getProviderDotColor = useCallback((provider: CloudProvider): string => {
    return getSyncDotColor(state.providers[provider].status);
  }, [state.providers]);
  
  const refresh = useCallback(() => {
    // Force a re-render by triggering state change notification
    // This is now a no-op since useSyncExternalStore handles updates automatically
  }, []);

  const ensureUnlocked = useCallback(async (): Promise<void> => {
    const current = manager.getState();
    if (current.securityState === 'UNLOCKED') return;
    if (current.securityState === 'NO_KEY') {
      throw new Error('No master key configured');
    }

    const bridge = netcattyBridge.get();
    const password = await bridge?.cloudSyncGetSessionPassword?.();
    if (password) {
      const ok = await manager.unlock(password);
      if (ok) return;
      void bridge?.cloudSyncClearSessionPassword?.();
    }

    throw new Error('Vault is locked');
  }, []);

  const syncNowWithUnlock = useCallback(async (payload: SyncPayload, opts?: CloudSyncRunOptions) => {
    await ensureUnlocked();
    const controller = new AbortController();
    let onAbort: (() => void) | undefined;
    if (opts?.signal) {
      if (opts.signal.aborted) controller.abort();
      else {
        onAbort = () => controller.abort();
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }
    }
    try {
      const results = await manager.syncAllProviders(payload, { ...opts, signal: controller.signal });
      const { commitPluginSidecarsAfterSuccessfulSync } = await import('../pluginSyncSidecarBridge');
      commitPluginSidecarsAfterSuccessfulSync(payload, results.values());
      return results;
    } finally {
      if (opts?.signal && onAbort) opts.signal.removeEventListener('abort', onAbort);
    }
  }, [ensureUnlocked]);

  const syncToProviderWithUnlock = useCallback(async (
    provider: CloudProvider,
    payload: SyncPayload,
    opts?: Pick<CloudSyncRunOptions, 'overrideShrink' | 'applyConvergentPayload' | 'signal' | 'forceSingleProvider'>,
  ) => {
    await ensureUnlocked();
    const controller = new AbortController();
    let onAbort: (() => void) | undefined;
    if (opts?.signal) {
      if (opts.signal.aborted) controller.abort();
      else {
        onAbort = () => controller.abort();
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }
    }
    try {
      const result = await manager.syncToProvider(provider, payload, { ...opts, signal: controller.signal });
      const { commitPluginSidecarsAfterSuccessfulSync } = await import('../pluginSyncSidecarBridge');
      commitPluginSidecarsAfterSuccessfulSync(payload, [result]);
      return result;
    } finally {
      if (opts?.signal && onAbort) opts.signal.removeEventListener('abort', onAbort);
    }
  }, [ensureUnlocked]);

  const downloadFromProviderWithUnlock = useCallback(async (provider: CloudProvider) => {
    await ensureUnlocked();
    return await manager.downloadFromProvider(provider);
  }, [ensureUnlocked]);

  const commitRemoteInspectionWithUnlock = useCallback(async (
    provider: CloudProvider,
    remoteFile: SyncedFile,
    payload: SyncPayload,
    opts: { recordDownload?: boolean } = {},
  ) => {
    await ensureUnlocked();
    await manager.commitRemoteInspection(provider, remoteFile, payload, opts);
  }, [ensureUnlocked]);

  const subscribeToEvents = useCallback(
    (callback: SyncEventCallback) => manager.subscribe(callback),
    [],
  );

  const getShrinkBlockedFinding = useCallback(
    () => manager.getShrinkBlockedFinding(),
    [],
  );

  const resolveConflictWithUnlock = useCallback(async (resolution: ConflictResolution) => {
    await ensureUnlocked();
    return await manager.resolveConflict(resolution);
  }, [ensureUnlocked]);

  const resolveConvergentConflictWithUnlock = useCallback(async (
    addressKey: string,
    candidateDot: string,
    applyPayload: (
      payload: SyncPayload,
      commitReplica: () => Promise<void>,
    ) => Promise<void>,
  ) => {
    await ensureUnlocked();
    // Collect live sidecars so conflict apply/upload does not revert plugin
    // settings that changed after the last provider baseline. Operational
    // collection failures must abort (not proceed as empty). Host gated off /
    // non-authoritative collect must omit the field (not last-known cache) so
    // apply preserves local DB sidecars.
    const {
      collectPluginSyncSidecarsFromHost,
      isPluginSidecarHostUnavailableError,
    } = await import('../pluginSyncSidecarBridge');
    let pluginSidecars: SyncPayload['pluginSidecars'] | undefined;
    try {
      const collected = await collectPluginSyncSidecarsFromHost({ liveOnly: true });
      if (collected) pluginSidecars = collected;
    } catch (error) {
      if (isPluginSidecarHostUnavailableError(error)) {
        // Host gated off: omit field so apply preserves local sidecars.
      } else {
        throw error;
      }
    }
    return manager.resolveConvergentConflict(addressKey, candidateDot, applyPayload, {
      pluginSidecars,
      aiSessions: (await import('../syncPayload')).collectAiSessionsForSync(),
    });
  }, [ensureUnlocked]);

  const refreshConvergentSyncConfig = useCallback(() => {
    return refreshConvergentSyncLocalConfigSnapshot();
  }, []);

  const setConvergentSyncEnabled = useCallback((enabled: boolean) => {
    const current = getConvergentSyncLocalConfig();
    const next = enabled
      ? setConvergentSyncLocalConfig({ enabled: true, initialized: current.initialized })
      : pauseConvergentSync();
    return next;
  }, []);

  const downgradeConvergentSyncWithUnlock = useCallback(async (
    confirmed: boolean,
    buildLocalPayload: () => SyncPayload | Promise<SyncPayload>,
    applyPayload: (
      payload: SyncPayload,
      commitReplica: () => Promise<void>,
    ) => Promise<void>,
  ) => {
    await ensureUnlocked();
    return manager.downgradeConvergentSync(confirmed, buildLocalPayload, applyPayload);
  }, [ensureUnlocked]);
  
  return {
    // State
    securityState: state.securityState,
    syncState: state.syncState,
    isUnlocked: state.securityState === 'UNLOCKED',
    isSyncing: state.syncState === 'SYNCING',
    providers: state.providers,
    currentConflict: state.currentConflict,
    lastError: state.lastError,
    deviceName: state.deviceName,
    autoSyncEnabled: state.autoSyncEnabled,
    autoSyncInterval: state.autoSyncInterval,
    syncStrategy: state.syncStrategy,
    localVersion: state.localVersion,
    localUpdatedAt: state.localUpdatedAt,
    remoteVersion: state.remoteVersion,
    remoteUpdatedAt: state.remoteUpdatedAt,
    syncHistory: state.syncHistory,
    pendingLocalSync: state.pendingLocalSync,
    convergentConflicts: state.convergentConflicts,
    convergentSyncConfig,
    
    // Computed
    hasAnyConnectedProvider,
    connectedProviderCount,
    overallSyncStatus,
    
    // Master Key Actions
    setupMasterKey,
    unlock,
    lock,
    changeMasterKey,
    verifyPassword,
    
    // Provider Actions
    connectWebDAV,
    connectS3,
    disconnectProvider,
    resetProviderStatus,

    // Sync Actions
    syncNow: syncNowWithUnlock,
    syncToProvider: syncToProviderWithUnlock,
    downloadFromProvider: downloadFromProviderWithUnlock,
    commitRemoteInspection: commitRemoteInspectionWithUnlock,
    resolveConflict: resolveConflictWithUnlock,
    resolveConvergentConflict: resolveConvergentConflictWithUnlock,
    downgradeConvergentSync: downgradeConvergentSyncWithUnlock,

    // Settings
    setAutoSync,
    setDeviceName,
    setSyncStrategy,
    aiSessionsSyncEnabled,
    setAiSessionsSyncEnabled,
    setConvergentSyncEnabled,
    refreshConvergentSyncConfig,

    // Local Data Reset
    resetLocalVersion: () => manager.resetLocalVersion(),

    // Utilities
    formatLastSync,
    getProviderDotColor,
    refresh,

    // Event subscription
    subscribeToEvents,

    // Shrink-block state query
    getShrinkBlockedFinding,
  };
};

export default useCloudSync;
