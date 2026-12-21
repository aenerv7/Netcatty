import React, { type Dispatch, type SetStateAction } from 'react';
import { AlertTriangle, Cloud, Database, Key, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import type { ConflictResolution, SyncPayload, SyncResult, WebDAVAuthType } from '../../domain/sync';
import type { ShrinkFinding } from '../../domain/syncGuards';
import { stripSyncPayloadEncryptedCredentials } from '../../domain/credentials';
import type { useCloudSync } from '../../application/state/useCloudSync';
import type { AiSessionSyncBaseline } from '../../application/syncPayload';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { toast } from '../ui/toast';
import { ConflictModal } from './CloudSyncControls';

type SyncController = ReturnType<typeof useCloudSync>;
type TextValues = Record<string, string | number>;
type Translate = (key: string, values?: TextValues) => string;
type StringSetter = Dispatch<SetStateAction<string>>;
type BooleanSetter = Dispatch<SetStateAction<boolean>>;

interface CloudSyncDialogsProps {
  t: Translate;
  sync: SyncController;
  showConflictModal: boolean;
  setShowConflictModal: BooleanSetter;
  handleResolveConflict: (resolution: ConflictResolution) => Promise<void>;
  showWebdavDialog: boolean;
  setShowWebdavDialog: BooleanSetter;
  webdavEndpoint: string;
  setWebdavEndpoint: StringSetter;
  webdavAuthType: WebDAVAuthType;
  setWebdavAuthType: Dispatch<SetStateAction<WebDAVAuthType>>;
  webdavUsername: string;
  setWebdavUsername: StringSetter;
  webdavPassword: string;
  setWebdavPassword: StringSetter;
  webdavToken: string;
  setWebdavToken: StringSetter;
  showWebdavSecret: boolean;
  setShowWebdavSecret: BooleanSetter;
  webdavAllowInsecure: boolean;
  setWebdavAllowInsecure: BooleanSetter;
  webdavError: string | null;
  webdavErrorDetail: string | null;
  isSavingWebdav: boolean;
  handleSaveWebdav: () => Promise<void>;
  showS3Dialog: boolean;
  setShowS3Dialog: BooleanSetter;
  s3Endpoint: string;
  setS3Endpoint: StringSetter;
  s3Region: string;
  setS3Region: StringSetter;
  s3Bucket: string;
  setS3Bucket: StringSetter;
  s3AccessKeyId: string;
  setS3AccessKeyId: StringSetter;
  s3SecretAccessKey: string;
  setS3SecretAccessKey: StringSetter;
  s3SessionToken: string;
  setS3SessionToken: StringSetter;
  s3Prefix: string;
  setS3Prefix: StringSetter;
  s3ForcePathStyle: boolean;
  setS3ForcePathStyle: BooleanSetter;
  s3AllowInsecure: boolean;
  setS3AllowInsecure: BooleanSetter;
  showS3Secret: boolean;
  setShowS3Secret: BooleanSetter;
  s3Error: string | null;
  s3ErrorDetail: string | null;
  isSavingS3: boolean;
  handleSaveS3: () => Promise<void>;
  showChangeKeyDialog: boolean;
  setShowChangeKeyDialog: BooleanSetter;
  currentMasterKey: string;
  setCurrentMasterKey: StringSetter;
  newMasterKey: string;
  setNewMasterKey: StringSetter;
  confirmNewMasterKey: string;
  setConfirmNewMasterKey: StringSetter;
  showMasterKey: boolean;
  setShowMasterKey: BooleanSetter;
  changeKeyError: string | null;
  setChangeKeyError: Dispatch<SetStateAction<string | null>>;
  isChangingKey: boolean;
  setIsChangingKey: BooleanSetter;
  showUnlockDialog: boolean;
  setShowUnlockDialog: BooleanSetter;
  unlockMasterKey: string;
  setUnlockMasterKey: StringSetter;
  showUnlockMasterKey: boolean;
  setShowUnlockMasterKey: BooleanSetter;
  unlockError: string | null;
  setUnlockError: Dispatch<SetStateAction<string | null>>;
  isUnlocking: boolean;
  setIsUnlocking: BooleanSetter;
  showClearLocalDialog: boolean;
  setShowClearLocalDialog: BooleanSetter;
  onBuildPayload: () => SyncPayload | Promise<SyncPayload>;
  onApplyPayload: (payload: SyncPayload, aiSessionBaseline?: AiSessionSyncBaseline) => void | Promise<void>;
  onApplyConvergentPayload: (
    payload: SyncPayload,
    commitReplica: () => Promise<void>,
    aiSessionBaseline?: AiSessionSyncBaseline,
  ) => Promise<void>;
  onClearLocalData?: () => void;
  ensureSyncablePayload: (payload: SyncPayload) => boolean;
  showForcePushConfirm: boolean;
  setShowForcePushConfirm: BooleanSetter;
  blockedFinding: Extract<ShrinkFinding, { suspicious: true }> | null;
  setBlockedFinding: Dispatch<SetStateAction<Extract<ShrinkFinding, { suspicious: true }> | null>>;
}

export const CloudSyncDialogs: React.FC<CloudSyncDialogsProps> = ({
  t,
  sync,
  showConflictModal,
  setShowConflictModal,
  handleResolveConflict,
  showWebdavDialog,
  setShowWebdavDialog,
  webdavEndpoint,
  setWebdavEndpoint,
  webdavAuthType,
  setWebdavAuthType,
  webdavUsername,
  setWebdavUsername,
  webdavPassword,
  setWebdavPassword,
  webdavToken,
  setWebdavToken,
  showWebdavSecret,
  setShowWebdavSecret,
  webdavAllowInsecure,
  setWebdavAllowInsecure,
  webdavError,
  webdavErrorDetail,
  isSavingWebdav,
  handleSaveWebdav,
  showS3Dialog,
  setShowS3Dialog,
  s3Endpoint,
  setS3Endpoint,
  s3Region,
  setS3Region,
  s3Bucket,
  setS3Bucket,
  s3AccessKeyId,
  setS3AccessKeyId,
  s3SecretAccessKey,
  setS3SecretAccessKey,
  s3SessionToken,
  setS3SessionToken,
  s3Prefix,
  setS3Prefix,
  s3ForcePathStyle,
  setS3ForcePathStyle,
  s3AllowInsecure,
  setS3AllowInsecure,
  showS3Secret,
  setShowS3Secret,
  s3Error,
  s3ErrorDetail,
  isSavingS3,
  handleSaveS3,
  showChangeKeyDialog,
  setShowChangeKeyDialog,
  currentMasterKey,
  setCurrentMasterKey,
  newMasterKey,
  setNewMasterKey,
  confirmNewMasterKey,
  setConfirmNewMasterKey,
  showMasterKey,
  setShowMasterKey,
  changeKeyError,
  setChangeKeyError,
  isChangingKey,
  setIsChangingKey,
  showUnlockDialog,
  setShowUnlockDialog,
  unlockMasterKey,
  setUnlockMasterKey,
  showUnlockMasterKey,
  setShowUnlockMasterKey,
  unlockError,
  setUnlockError,
  isUnlocking,
  setIsUnlocking,
  showClearLocalDialog,
  setShowClearLocalDialog,
  onBuildPayload,
  onApplyPayload,
  onApplyConvergentPayload,
  onClearLocalData,
  ensureSyncablePayload,
  showForcePushConfirm,
  setShowForcePushConfirm,
  blockedFinding,
  setBlockedFinding
}) => (
  <>
            {/* Modals */}
            <ConflictModal
                open={showConflictModal}
                conflict={sync.currentConflict}
                onResolve={handleResolveConflict}
                onClose={() => setShowConflictModal(false)}
            />

            <Dialog open={showWebdavDialog} onOpenChange={setShowWebdavDialog}>
                <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto z-[70]">
                    <DialogHeader>
                        <DialogTitle>{t('cloudSync.webdav.title')}</DialogTitle>
                        <DialogDescription>{t('cloudSync.webdav.desc')}</DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>{t('cloudSync.webdav.endpoint')}</Label>
                            <Input
                                value={webdavEndpoint}
                                onChange={(e) => setWebdavEndpoint(e.target.value)}
                                placeholder="https://dav.example.com/remote.php/webdav/"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.webdav.authType')}</Label>
                            <Select value={webdavAuthType} onValueChange={(value) => setWebdavAuthType(value as WebDAVAuthType)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="basic">{t('cloudSync.webdav.auth.basic')}</SelectItem>
                                    <SelectItem value="digest">{t('cloudSync.webdav.auth.digest')}</SelectItem>
                                    <SelectItem value="token">{t('cloudSync.webdav.auth.token')}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {webdavAuthType !== 'token' ? (
                            <>
                                <div className="space-y-2">
                                    <Label>{t('cloudSync.webdav.username')}</Label>
                                    <Input
                                        value={webdavUsername}
                                        onChange={(e) => setWebdavUsername(e.target.value)}
                                        autoComplete="username"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>{t('cloudSync.webdav.password')}</Label>
                                    <Input
                                        type={showWebdavSecret ? 'text' : 'password'}
                                        value={webdavPassword}
                                        onChange={(e) => setWebdavPassword(e.target.value)}
                                        autoComplete="current-password"
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="space-y-2">
                                <Label>{t('cloudSync.webdav.token')}</Label>
                                <Input
                                    type={showWebdavSecret ? 'text' : 'password'}
                                    value={webdavToken}
                                    onChange={(e) => setWebdavToken(e.target.value)}
                                />
                            </div>
                        )}

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={showWebdavSecret}
                                onChange={(e) => setShowWebdavSecret(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.webdav.showSecret')}
                        </label>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={webdavAllowInsecure}
                                onChange={(e) => setWebdavAllowInsecure(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.webdav.allowInsecure')}
                        </label>

                        {webdavError && (
                            <p className="text-sm text-red-500">{webdavError}</p>
                        )}
                        {webdavErrorDetail && (
                            <pre className="text-xs text-red-400 whitespace-pre-wrap rounded-md border border-red-500/30 bg-red-500/10 p-2">
                                {webdavErrorDetail}
                            </pre>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowWebdavDialog(false)}
                            disabled={isSavingWebdav}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            onClick={handleSaveWebdav}
                            disabled={isSavingWebdav}
                            className="gap-2"
                        >
                            {isSavingWebdav ? <Loader2 size={16} className="animate-spin" /> : <Cloud size={16} />}
                            {t('common.save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showS3Dialog} onOpenChange={setShowS3Dialog}>
                <DialogContent className="sm:max-w-[520px] max-h-[80vh] overflow-y-auto z-[70]">
                    <DialogHeader>
                        <DialogTitle>{t('cloudSync.s3.title')}</DialogTitle>
                        <DialogDescription>{t('cloudSync.s3.desc')}</DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>{t('cloudSync.s3.endpoint')}</Label>
                            <Input
                                value={s3Endpoint}
                                onChange={(e) => setS3Endpoint(e.target.value)}
                                placeholder="https://s3.example.com"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <Label>{t('cloudSync.s3.region')}</Label>
                                <Input
                                    value={s3Region}
                                    onChange={(e) => setS3Region(e.target.value)}
                                    placeholder="us-east-1"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>{t('cloudSync.s3.bucket')}</Label>
                                <Input
                                    value={s3Bucket}
                                    onChange={(e) => setS3Bucket(e.target.value)}
                                    placeholder="pitty-backups"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.s3.accessKeyId')}</Label>
                            <Input
                                value={s3AccessKeyId}
                                onChange={(e) => setS3AccessKeyId(e.target.value)}
                                autoComplete="off"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.s3.secretAccessKey')}</Label>
                            <Input
                                type={showS3Secret ? 'text' : 'password'}
                                value={s3SecretAccessKey}
                                onChange={(e) => setS3SecretAccessKey(e.target.value)}
                                autoComplete="off"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.s3.sessionToken')}</Label>
                            <Input
                                type={showS3Secret ? 'text' : 'password'}
                                value={s3SessionToken}
                                onChange={(e) => setS3SessionToken(e.target.value)}
                                autoComplete="off"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.s3.prefix')}</Label>
                            <Input
                                value={s3Prefix}
                                onChange={(e) => setS3Prefix(e.target.value)}
                                placeholder="backups/pitty"
                            />
                        </div>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={s3ForcePathStyle}
                                onChange={(e) => setS3ForcePathStyle(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.s3.forcePathStyle')}
                        </label>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={s3AllowInsecure}
                                onChange={(e) => setS3AllowInsecure(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.s3.allowInsecure')}
                        </label>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={showS3Secret}
                                onChange={(e) => setShowS3Secret(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.s3.showSecret')}
                        </label>

                        {s3Error && (
                            <p className="text-sm text-red-500">{s3Error}</p>
                        )}
                        {s3ErrorDetail && (
                            <pre className="text-xs text-red-400 whitespace-pre-wrap rounded-md border border-red-500/30 bg-red-500/10 p-2">
                                {s3ErrorDetail}
                            </pre>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowS3Dialog(false)}
                            disabled={isSavingS3}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            onClick={handleSaveS3}
                            disabled={isSavingS3}
                            className="gap-2"
                        >
                            {isSavingS3 ? <Loader2 size={16} className="animate-spin" /> : <Database size={16} />}
                            {t('common.save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showChangeKeyDialog} onOpenChange={setShowChangeKeyDialog}>
                <DialogContent className="sm:max-w-[420px]">
                    <DialogHeader>
                        <DialogTitle>{t('cloudSync.changeKey.title')}</DialogTitle>
                        <DialogDescription>
                            {t('cloudSync.changeKey.desc')}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>{t('cloudSync.changeKey.current')}</Label>
                            <Input
                                type={showMasterKey ? 'text' : 'password'}
                                value={currentMasterKey}
                                onChange={(e) => setCurrentMasterKey(e.target.value)}
                                placeholder={t('cloudSync.changeKey.currentPlaceholder')}
                                autoFocus
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.changeKey.new')}</Label>
                            <Input
                                type={showMasterKey ? 'text' : 'password'}
                                value={newMasterKey}
                                onChange={(e) => setNewMasterKey(e.target.value)}
                                placeholder={t('cloudSync.changeKey.newPlaceholder')}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('cloudSync.changeKey.confirmNew')}</Label>
                            <Input
                                type={showMasterKey ? 'text' : 'password'}
                                value={confirmNewMasterKey}
                                onChange={(e) => setConfirmNewMasterKey(e.target.value)}
                                placeholder={t('cloudSync.changeKey.confirmPlaceholder')}
                            />
                        </div>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={showMasterKey}
                                onChange={(e) => setShowMasterKey(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.changeKey.showKeys')}
                        </label>

                        {changeKeyError && (
                            <p className="text-sm text-red-500">{changeKeyError}</p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowChangeKeyDialog(false)}
                            disabled={isChangingKey}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            onClick={async () => {
                                setChangeKeyError(null);
                                if (!currentMasterKey || !newMasterKey || !confirmNewMasterKey) {
                                    setChangeKeyError(t('cloudSync.changeKey.fillAll'));
                                    return;
                                }
                                if (newMasterKey.length < 8) {
                                    setChangeKeyError(t('cloudSync.changeKey.minLength'));
                                    return;
                                }
                                if (newMasterKey !== confirmNewMasterKey) {
                                    setChangeKeyError(t('cloudSync.changeKey.notMatch'));
                                    return;
                                }

                                let payloadForReencrypt: SyncPayload | null = null;
                                if (sync.hasAnyConnectedProvider) {
                                    const payload = await onBuildPayload();
                                    if (!ensureSyncablePayload(payload)) {
                                        setChangeKeyError(t('sync.credentialsUnavailable'));
                                        return;
                                    }
                                    payloadForReencrypt = payload;
                                }

                                setIsChangingKey(true);
                                try {
                                    const ok = await sync.changeMasterKey(currentMasterKey, newMasterKey);
                                    if (!ok) {
                                        setChangeKeyError(t('cloudSync.changeKey.incorrectCurrent'));
                                        return;
                                    }

                                    if (payloadForReencrypt) {
                                        const aiSessionBaseline = payloadForReencrypt.aiSessions ?? [];
                                        await sync.syncNow(payloadForReencrypt, {
                                            applyConvergentPayload: (result, commitReplica) =>
                                                onApplyConvergentPayload(result, commitReplica, aiSessionBaseline),
                                        });
                                    }

                                    toast.success(t('cloudSync.changeKey.updatedToast'));
                                    setShowChangeKeyDialog(false);
                                } catch (error) {
                                    setChangeKeyError(error instanceof Error ? error.message : t('cloudSync.changeKey.failed'));
                                } finally {
                                    setIsChangingKey(false);
                                }
                            }}
                            disabled={isChangingKey}
                            className="gap-2"
                        >
                            {isChangingKey ? <Loader2 size={16} className="animate-spin" /> : <Key size={16} />}
                            {t('cloudSync.changeKey.updateButton')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showUnlockDialog} onOpenChange={setShowUnlockDialog}>
                <DialogContent className="sm:max-w-[420px]">
                    <DialogHeader>
                        <DialogTitle>{t('cloudSync.unlock.title')}</DialogTitle>
                        <DialogDescription>
                            {t('cloudSync.unlock.desc')}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>{t('cloudSync.unlock.masterKey')}</Label>
                            <Input
                                type={showUnlockMasterKey ? 'text' : 'password'}
                                value={unlockMasterKey}
                                onChange={(e) => setUnlockMasterKey(e.target.value)}
                                placeholder={t('cloudSync.unlock.placeholder')}
                                autoFocus
                            />
                        </div>

                        <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
                            <input
                                type="checkbox"
                                checked={showUnlockMasterKey}
                                onChange={(e) => setShowUnlockMasterKey(e.target.checked)}
                                className="accent-primary"
                            />
                            {t('cloudSync.unlock.showKey')}
                        </label>

                        {unlockError && (
                            <p className="text-sm text-red-500">{unlockError}</p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowUnlockDialog(false)}
                            disabled={isUnlocking}
                        >
                            {t('cloudSync.unlock.notNow')}
                        </Button>
                        <Button
                            onClick={async () => {
                                setUnlockError(null);
                                if (!unlockMasterKey) {
                                    setUnlockError(t('cloudSync.unlock.empty'));
                                    return;
                                }
                                setIsUnlocking(true);
                                try {
                                    const ok = await sync.unlock(unlockMasterKey);
                                    if (!ok) {
                                        setUnlockError(t('cloudSync.unlock.incorrect'));
                                        return;
                                    }
                                    toast.success(t('cloudSync.unlock.readyToast'));
                                    setShowUnlockDialog(false);
                                    setUnlockMasterKey('');
                                } catch (error) {
                                    setUnlockError(error instanceof Error ? error.message : t('cloudSync.unlock.failed'));
                                } finally {
                                    setIsUnlocking(false);
                                }
                            }}
                            disabled={isUnlocking}
                            className="gap-2"
                        >
                            {isUnlocking ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                            {t('cloudSync.unlock.unlockButton')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Clear Local Data Confirmation Dialog */}
            <Dialog open={showClearLocalDialog} onOpenChange={setShowClearLocalDialog}>
                <DialogContent className="sm:max-w-[400px] z-[70]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <AlertTriangle size={20} />
                            {t('cloudSync.clearLocal.dialog.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('cloudSync.clearLocal.dialog.desc')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            onClick={() => setShowClearLocalDialog(false)}
                        >
                            {t('cloudSync.clearLocal.dialog.cancel')}
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                onClearLocalData?.();
                                sync.resetLocalVersion();
                                setShowClearLocalDialog(false);
                                toast.success(t('cloudSync.clearLocal.toast.desc'), t('cloudSync.clearLocal.toast.title'));
                            }}
                        >
                            <Trash2 size={14} className="mr-1" />
                            {t('cloudSync.clearLocal.dialog.confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Force-push confirmation modal (Task 8) */}
            {showForcePushConfirm && blockedFinding && (
                <Dialog open onOpenChange={(open) => !open && setShowForcePushConfirm(false)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{t('sync.forcePush.title')}</DialogTitle>
                        </DialogHeader>
                        <p className="text-sm">
                            {t('sync.forcePush.body', {
                                lost: blockedFinding.lost,
                                entityType: t(`sync.entityType.${blockedFinding.entityType}`),
                            })}
                        </p>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setShowForcePushConfirm(false)}>
                                {t('sync.forcePush.cancel')}
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={async () => {
                                    const localPayload = await onBuildPayload();
                                    if (!ensureSyncablePayload(localPayload)) {
                                        setShowForcePushConfirm(false);
                                        return;
                                    }
                                    setShowForcePushConfirm(false);
                                    try {
                                        const results = await sync.syncNow(localPayload, {
                                            overrideShrink: true,
                                            applyConvergentPayload: (result, commitReplica) =>
                                                onApplyConvergentPayload(result, commitReplica, localPayload.aiSessions ?? []),
                                        });

                                        // Apply any merged payload BEFORE clearing the banner. If a merge happened
                                        // during force-push (remote changed), the merged result is what the cloud
                                        // now has — applying it to local state prevents the next sync from
                                        // re-deleting the remote additions we just merged in.
                                        for (const result of results.values()) {
                                            if (result.mergedPayload && !result.mergedPayloadApplied) {
                                                const portableMerged = stripSyncPayloadEncryptedCredentials(result.mergedPayload);
                                                await Promise.resolve(onApplyPayload(portableMerged, localPayload.aiSessions ?? []));
                                                if (result.remoteFile) {
                                                    await sync.commitRemoteInspection(result.provider, result.remoteFile, portableMerged, {
                                                        recordDownload: true,
                                                    });
                                                }
                                                break; // All providers share the same merged payload
                                            }
                                        }

                                        const syncResults = Array.from(results.values()) as SyncResult[];
                                        const allOk = syncResults.every((r) => r.success);
                                        if (allOk) {
                                            setBlockedFinding(null);
                                        } else {
                                            // Surface the failure but KEEP the banner so the user can retry or
                                            // restore. Find the first error string to display.
                                            const firstError = syncResults
                                                .find((r) => !r.success)
                                                ?.error ?? t('sync.toast.errorTitle');
                                            toast.error(firstError, t('sync.toast.errorTitle'));
                                        }
                                    } catch (err) {
                                        toast.error(String(err), t('sync.toast.errorTitle'));
                                    }
                                }}
                            >
                                {t('sync.forcePush.confirm')}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
  </>
);
