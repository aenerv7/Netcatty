/**
 * Cloud Sync Adapters - Unified Export
 */

import type {
  CloudProvider,
  SyncedFile,
  OAuthTokens,
  ProviderAccount,
  WebDAVConfig,
  S3Config,
} from '../../../domain/sync';
import { assertCloudProviderId } from '../../../domain/cloudProviderIds';
import type { EncryptedObjectStorage } from '../../../domain/encryptedObjectStorage';
import {
  cloudAdapterAsEncryptedObjectStorage,
  encryptedObjectStorageAsCloudAdapter,
  webdavEncryptedObjectCapabilities,
} from './encryptedObjectStorageBridge';

/**
 * Unified adapter interface
 */
export interface CloudAdapter {
  readonly isAuthenticated: boolean;
  readonly accountInfo: ProviderAccount | null;
  readonly resourceId: string | null;
  /** Validator tied to the exact snapshot read or successfully written. */
  readonly remoteValidator?: { signature: string; etag: string };
  inspectRemote?(etag: string): Promise<{ remoteFile: SyncedFile | null; notModified?: boolean }>;
  
  signOut(): void;
  initializeSync(): Promise<string | null>;
  upload(syncedFile: SyncedFile, options?: { signal?: AbortSignal }): Promise<string>;
  download(options?: { signal?: AbortSignal }): Promise<SyncedFile | null>;
  deleteSync(options?: { signal?: AbortSignal }): Promise<void>;
  getTokens(): OAuthTokens | null;
}

export type { EncryptedObjectStorage };

export const createAdapter = async (
  provider: CloudProvider,
  _tokens?: OAuthTokens,
  resourceId?: string,
  config?: WebDAVConfig | S3Config,
): Promise<CloudAdapter> => {
  switch (assertCloudProviderId(provider)) {
    case 'webdav': {
      const { WebDAVAdapter } = await import('./WebDAVAdapter');
      const raw = new WebDAVAdapter(config as WebDAVConfig | undefined, resourceId);
      const storage = cloudAdapterAsEncryptedObjectStorage(raw, 'webdav', {
        capabilities: webdavEncryptedObjectCapabilities(),
      });
      return encryptedObjectStorageAsCloudAdapter(storage, {
        account: raw.accountInfo,
        // Match raw WebDAVAdapter: config present ⇒ authenticated for cache reuse.
        initiallyAuthenticated: raw.isAuthenticated,
        // Preserve constructor/persisted resourceId; refresh from raw after connect.
        resourceId: raw.resourceId ?? resourceId ?? null,
        resolveResourceId: () => raw.resourceId,
        // WebDAVAdapter.upload already performs pad + strict body verify; skip the
        // shared bridge's second full re-read to avoid write amplification.
        assumeVerifiedWrites: true,
        remoteInspection: raw,
      });
    }
    case 's3': {
      const { S3Adapter } = await import('./S3Adapter');
      return new S3Adapter(config as S3Config | undefined, resourceId);
    }
  }
};

/**
 * View a CloudAdapter as EncryptedObjectStorage. WebDAV is the first built-in
 * adapted through this shared surface for configuration, secrets, upload,
 * download, verification, and recovery exercises.
 */
export const asEncryptedObjectStorage = (
  provider: CloudProvider,
  adapter: CloudAdapter,
): EncryptedObjectStorage =>
  cloudAdapterAsEncryptedObjectStorage(adapter, assertCloudProviderId(provider), {
    capabilities: provider === 'webdav'
      ? webdavEncryptedObjectCapabilities()
      : {
        revisions: false,
        conditionalWrites: false,
        atomicReplacement: provider === 'webdav' || provider === 's3',
      },
  });
