import React, { useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { Database, Server, Trash2 } from 'lucide-react';
import type {
  CloudProvider,
  ConvergentFieldConflict,
  ConvergentMigrationPreview,
  SyncPayload,
} from '../../domain/sync';
import type { useCloudSync } from '../../application/state/useCloudSync';
import { isProviderReadyForSync } from '../../domain/sync';
import { Switch } from '../ui/switch';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger } from '../ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { toast } from '../ui/toast';
import { ProviderCard, Toggle } from './CloudSyncControls';
import { LocalBackupsPanel } from './CloudSyncLocalBackupsPanel';
import { ConvergentSyncPanel } from './ConvergentSyncPanel';
import { SettingsAnchor } from '../settings/settings-ui';

type SyncController = ReturnType<typeof useCloudSync>;
type Translate = (key: string, values?: Record<string, string | number>) => string;

interface CloudSyncDashboardTabsProps {
  activeTab: 'providers' | 'status';
  setActiveTab: Dispatch<SetStateAction<'providers' | 'status'>>;
  t: Translate;
  sync: SyncController;
  resolvedLocale: string | null;
  localBackupsRef: RefObject<HTMLDivElement | null>;
  isConnectDisabled: (provider: CloudProvider) => boolean;
  openWebdavDialog: () => void;
  openS3Dialog: () => void;
  handleSync: (provider: CloudProvider) => Promise<void>;
  onApplyPayload: (payload: SyncPayload) => void | Promise<void>;
  onApplyLocalPayload?: (payload: SyncPayload) => void | Promise<void>;
  setShowClearLocalDialog: Dispatch<SetStateAction<boolean>>;
  convergentConfig: { enabled: boolean; initialized: boolean };
  convergentPreview: ConvergentMigrationPreview | null;
  convergentBusy: boolean;
  convergentError: string | null;
  convergentConflicts: ConvergentFieldConflict[];
  onToggleConvergent: (enabled: boolean) => void | Promise<void>;
  onConfirmConvergentMigration: () => void | Promise<void>;
  onCancelConvergentMigration: () => void;
  onResolveConvergentConflict: (addressKey: string, candidateDot: string) => void | Promise<void>;
  onDowngradeConvergent: () => void | Promise<void>;
}

export const CloudSyncDashboardTabs: React.FC<CloudSyncDashboardTabsProps> = ({
  activeTab,
  setActiveTab,
  t,
  sync,
  resolvedLocale,
  localBackupsRef,
  isConnectDisabled,
  openWebdavDialog,
  openS3Dialog,
  handleSync,
  onApplyPayload,
  onApplyLocalPayload,
  setShowClearLocalDialog,
  convergentConfig,
  convergentPreview,
  convergentBusy,
  convergentError,
  convergentConflicts,
  onToggleConvergent,
  onConfirmConvergentMigration,
  onCancelConvergentMigration,
  onResolveConvergentConflict,
  onDowngradeConvergent,
}) => {
  const [aiSessionsSyncBusy, setAiSessionsSyncBusy] = useState(false);

  return (
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'providers' | 'status')} className="space-y-4">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="providers">{t('cloudSync.providers.title')}</TabsTrigger>
                    <TabsTrigger value="status">{t('cloudSync.status.title')}</TabsTrigger>
                </TabsList>

                <TabsContent value="providers" className="space-y-3">
                    <SettingsAnchor anchorId="sync-providers" className="space-y-3">
                    <ProviderCard
                        provider="webdav"
                        name={t('cloudSync.provider.webdav')}
                        icon={<Server size={24} />}
                        isConnected={isProviderReadyForSync(sync.providers.webdav)}
                        isSyncing={sync.providers.webdav.status === 'syncing'}
                        isConnecting={sync.providers.webdav.status === 'connecting'}
                        account={sync.providers.webdav.account}
                        lastSync={sync.providers.webdav.lastSync}
                        error={sync.providers.webdav.error}
                        disabled={isConnectDisabled('webdav')}
                        onEdit={openWebdavDialog}
                        onConnect={openWebdavDialog}
                        onDisconnect={() => sync.disconnectProvider('webdav')}
                        onSync={() => handleSync('webdav')}
                    />

                    <ProviderCard
                        provider="s3"
                        name={t('cloudSync.provider.s3')}
                        icon={<Database size={24} />}
                        isConnected={isProviderReadyForSync(sync.providers.s3)}
                        isSyncing={sync.providers.s3.status === 'syncing'}
                        isConnecting={sync.providers.s3.status === 'connecting'}
                        account={sync.providers.s3.account}
                        lastSync={sync.providers.s3.lastSync}
                        error={sync.providers.s3.error}
                        disabled={isConnectDisabled('s3')}
                        onEdit={openS3Dialog}
                        onConnect={openS3Dialog}
                        onDisconnect={() => sync.disconnectProvider('s3')}
                        onSync={() => handleSync('s3')}
                    />
                    </SettingsAnchor>
                </TabsContent>

                <TabsContent value="status" className="space-y-4">
                    <ConvergentSyncPanel
                        t={t}
                        resolvedLocale={resolvedLocale}
                        config={convergentConfig}
                        preview={convergentPreview}
                        busy={convergentBusy}
                        error={convergentError}
                        conflicts={convergentConflicts}
                        onToggle={onToggleConvergent}
                        onConfirmMigration={onConfirmConvergentMigration}
                        onCancelMigration={onCancelConvergentMigration}
                        onResolveConflict={onResolveConvergentConflict}
                        onDowngrade={onDowngradeConvergent}
                    />

                    <SettingsAnchor anchorId="sync-auto-sync" className="p-4 rounded-lg border bg-card">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-sm font-medium">{t('cloudSync.autoSync.title')}</div>
                                <div className="text-xs text-muted-foreground">
                                    {t('cloudSync.autoSync.desc')}
                                </div>
                            </div>
                            <Toggle
                                checked={sync.autoSyncEnabled}
                                onChange={(enabled) => sync.setAutoSync(enabled)}
                                disabled={!sync.hasAnyConnectedProvider}
                            />
                        </div>
                    </SettingsAnchor>

                    <SettingsAnchor anchorId="sync-strategy" className="p-4 rounded-lg border bg-card space-y-3">
                        <div>
                            <div className="text-sm font-medium">{t('cloudSync.strategy.title')}</div>
                            <div className="text-xs text-muted-foreground">
                                {t('cloudSync.strategy.desc')}
                            </div>
                        </div>
                        <Select
                            value={sync.syncStrategy}
                            onValueChange={(value) => sync.setSyncStrategy(value as typeof sync.syncStrategy)}
                        >
                            <SelectTrigger
                                aria-label={t('cloudSync.strategy.title')}
                                className="h-10"
                            >
                                {sync.syncStrategy === 'preferCloud'
                                    ? t('cloudSync.strategy.preferCloud')
                                    : sync.syncStrategy === 'preferLocal'
                                        ? t('cloudSync.strategy.preferLocal')
                                        : sync.syncStrategy === 'smartMergePreserve'
                                            ? t('cloudSync.strategy.smartMergePreserve')
                                            : t('cloudSync.strategy.smartMerge')}
                            </SelectTrigger>
                            <SelectContent className="max-w-[min(520px,var(--radix-select-trigger-width))]">
                                <SelectItem value="smartMerge" className="items-start py-2">
                                    <div className="space-y-0.5">
                                        <div>{t('cloudSync.strategy.smartMerge')}</div>
                                        <div className="text-xs text-muted-foreground leading-snug">
                                            {t('cloudSync.strategy.smartMergeDesc')}
                                        </div>
                                    </div>
                                </SelectItem>
                                <SelectItem value="smartMergePreserve" className="items-start py-2">
                                    <div className="space-y-0.5">
                                        <div>{t('cloudSync.strategy.smartMergePreserve')}</div>
                                        <div className="text-xs text-muted-foreground leading-snug">
                                            {t('cloudSync.strategy.smartMergePreserveDesc')}
                                        </div>
                                    </div>
                                </SelectItem>
                                <SelectItem value="preferCloud" className="items-start py-2">
                                    <div className="space-y-0.5">
                                        <div>{t('cloudSync.strategy.preferCloud')}</div>
                                        <div className="text-xs text-muted-foreground leading-snug">
                                            {t('cloudSync.strategy.preferCloudDesc')}
                                        </div>
                                    </div>
                                </SelectItem>
                                <SelectItem value="preferLocal" className="items-start py-2">
                                    <div className="space-y-0.5">
                                        <div>{t('cloudSync.strategy.preferLocal')}</div>
                                        <div className="text-xs text-muted-foreground leading-snug">
                                            {t('cloudSync.strategy.preferLocalDesc')}
                                        </div>
                                    </div>
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsAnchor>

                    <SettingsAnchor anchorId="sync-ai-sessions" className="p-4 rounded-lg border bg-card">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="text-sm font-medium">{t('cloudSync.aiSessions.title')}</div>
                                <div className="text-xs text-muted-foreground mt-1">
                                    {t('cloudSync.aiSessions.desc')}
                                    {' '}{t('cloudSync.aiSessions.compatibility')}
                                </div>
                            </div>
                            <Switch
                                aria-label={t('cloudSync.aiSessions.title')}
                                checked={sync.aiSessionsSyncEnabled}
                                disabled={aiSessionsSyncBusy}
                                onCheckedChange={(enabled) => {
                                    setAiSessionsSyncBusy(true);
                                    void sync.setAiSessionsSyncEnabled(enabled).catch(() => {
                                        toast.error(t('cloudSync.aiSessions.enableFailed'));
                                    }).finally(() => setAiSessionsSyncBusy(false));
                                }}
                            />
                        </div>
                    </SettingsAnchor>

                    {sync.hasAnyConnectedProvider && (
                        <div className="space-y-3">
                            {/* Version Info Cards */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 rounded-lg border bg-card">
                                    <div className="text-xs text-muted-foreground mb-1">{t('cloudSync.status.localVersion')}</div>
                                    <div className="text-lg font-semibold">v{sync.localVersion}</div>
                                    <div className="text-xs text-muted-foreground">
                                        {sync.localUpdatedAt
                                            ? new Date(sync.localUpdatedAt).toLocaleString(resolvedLocale || undefined)
                                            : t('cloudSync.lastSync.never')}
                                    </div>
                                </div>
                                <div className="p-3 rounded-lg border bg-card">
                                    <div className="text-xs text-muted-foreground mb-1">{t('cloudSync.status.remoteVersion')}</div>
                                    <div className="text-lg font-semibold">v{sync.remoteVersion}</div>
                                    <div className="text-xs text-muted-foreground">
                                        {sync.remoteUpdatedAt
                                            ? new Date(sync.remoteUpdatedAt).toLocaleString(resolvedLocale || undefined)
                                            : t('cloudSync.lastSync.never')}
                                    </div>
                                </div>
                            </div>

                            {/* Sync History */}
                            {sync.syncHistory.length > 0 && (
                                <div className="rounded-lg border bg-card">
                                    <div className="px-3 py-2 border-b border-border/60">
                                        <div className="text-sm font-medium">{t('cloudSync.history.title')}</div>
                                    </div>
                                    <div className="max-h-48 overflow-y-auto">
                                        {sync.syncHistory.slice(0, 10).map((entry) => (
                                            <div key={entry.id} className="px-3 py-2 flex items-center gap-2 border-b border-border/30 last:border-b-0">
                                                <div className={cn(
                                                    "w-2 h-2 rounded-full shrink-0",
                                                    entry.success ? "bg-green-500" : "bg-red-500"
                                                )} />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-medium capitalize">
                                                            {entry.action === 'upload'
                                                                ? t('cloudSync.history.upload')
                                                                : entry.action === 'download'
                                                                    ? t('cloudSync.history.download')
                                                                    : t('cloudSync.history.resolved')}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            v{entry.localVersion}
                                                        </span>
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground truncate">
                                                        {new Date(entry.timestamp).toLocaleString(resolvedLocale || undefined)}
                                                        {entry.deviceName && ` · ${entry.deviceName}`}
                                                    </div>
                                                </div>
                                                {entry.error && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="text-xs text-red-500 truncate max-w-24 cursor-default">
                                                                {t('cloudSync.history.error')}
                                                            </span>
                                                        </TooltipTrigger>
                                                        <TooltipContent>{entry.error}</TooltipContent>
                                                    </Tooltip>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <SettingsAnchor anchorId="sync-local-backups">
                    <div ref={localBackupsRef}>
                        <LocalBackupsPanel
                            onApplyPayload={onApplyLocalPayload ?? onApplyPayload}
                        />
                    </div>
                    </SettingsAnchor>

                    {/* Clear Local Data */}
                    <SettingsAnchor anchorId="sync-clear-local" className="p-4 rounded-lg border border-destructive/30 bg-destructive/5">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-sm font-medium">{t('cloudSync.clearLocal.title')}</div>
                                <div className="text-xs text-muted-foreground">
                                    {t('cloudSync.clearLocal.desc')}
                                </div>
                            </div>
                            <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => setShowClearLocalDialog(true)}
                            >
                                <Trash2 size={14} className="mr-1" />
                                {t('cloudSync.clearLocal.button')}
                            </Button>
                        </div>
                    </SettingsAnchor>
                </TabsContent>
            </Tabs>
  );
};
