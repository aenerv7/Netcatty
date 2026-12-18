import React from 'react';
import { useI18n } from '../../application/i18n/I18nProvider';
import type { TerminalSession, Workspace } from '../../domain/models';
import { usePluginAIContextHost } from '../../application/state/usePluginAIContextHost';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';

export function PluginAIContextHost({ sessions, workspaces }: { sessions: TerminalSession[]; workspaces: Workspace[] }) {
  const { t } = useI18n();
  const { choice, noteId, setNoteId, noteChoices } = usePluginAIContextHost({ sessions, workspaces });
  return <Dialog open={choice !== null} onOpenChange={(open) => { if (!open) choice?.cancel(); }}>
    <DialogContent data-host-security-surface="">
      <DialogHeader><DialogTitle>{t('plugins.aiContextHost.title')}</DialogTitle>
        <DialogDescription>{t('plugins.aiContextHost.desc')}</DialogDescription></DialogHeader>
      <label className="text-sm" htmlFor="plugin-ai-note">{t('plugins.aiContextHost.noteLabel')}</label>
      <select id="plugin-ai-note" value={noteId} onChange={(event) => setNoteId(event.target.value)} className="rounded border border-border bg-background p-2 text-foreground">
        <option value="">{t('plugins.aiContextHost.noNote')}</option>
        {noteChoices.map((note) => <option key={note.id} value={note.id}>{note.title}</option>)}
      </select>
      <DialogFooter><Button variant="outline" onClick={() => choice?.cancel()}>{t('common.cancel')}</Button>
        <Button onClick={() => choice?.confirm(noteId)}>{t('plugins.aiContextHost.confirm')}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
