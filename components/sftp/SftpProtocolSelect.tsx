import React, { useId, useState } from "react";
import { useI18n } from "../../application/i18n/I18nProvider";
import type { SftpPane } from "../../application/state/sftp/types";
import type { SftpStateApi } from "../../application/state/useSftpState";
import { toast } from "../ui/toast";

interface ProtocolProps {
  pane: SftpPane;
  side: "left" | "right";
  sudo?: boolean;
  transfersActive?: boolean;
  switchFileProtocol: SftpStateApi["switchFileProtocol"];
}

export function SftpProtocolSelect({ pane, side, sudo, transfersActive, switchFileProtocol }: ProtocolProps) {
  const { t } = useI18n();
  const hintId = useId();
  const [switching, setSwitching] = useState(false);
  const { connection } = pane;
  if (!connection || connection.isLocal || connection.status !== "connected") {
    return null;
  }

  const requested = connection.requestedFileProtocol ?? "auto";
  const actual = connection.fileProtocol;
  const busy = switching || pane.loading || pane.reconnecting;
  const disabled = busy || sudo || transfersActive;
  const hint = sudo ? t("sftp.protocol.sudo")
    : transfersActive ? t("sftp.protocol.transfers")
    : t("sftp.protocol.session");

  // Keep the request selected even when Auto negotiated a different protocol.
  const label = (protocol: "auto" | "sftp" | "scp") => {
    const name = protocol === "auto" ? t("hostDetails.sftp.fileProtocol.auto") : protocol.toUpperCase();
    if (protocol === requested && actual && actual !== requested) {
      return `${name} → ${actual.toUpperCase()}`;
    }
    return name;
  };

  const onChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.currentTarget.value;
    if (disabled || next === requested || (next !== "auto" && next !== "sftp" && next !== "scp")) {
      return;
    }

    setSwitching(true);
    try {
      await switchFileProtocol(side, next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("sftp.protocol.failed"), t("terminal.layer.sftp"));
    } finally {
      setSwitching(false);
    }
  };

  return (
    <span className="shrink-0" title={hint}>
      <select
        className="h-6 rounded border border-border/60 bg-background px-1 text-[11px] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        aria-label={`${t("hostDetails.sftp.fileProtocol")} · ${t(`common.${side}`)} · ${connection.hostLabel}`}
        aria-describedby={hintId}
        value={requested}
        disabled={disabled}
        onChange={onChange}
      >
        <option value="auto">{label("auto")}</option>
        <option value="sftp">{label("sftp")}</option>
        <option value="scp">{label("scp")}</option>
      </select>
      <span className="sr-only" id={hintId}>{hint}</span>
    </span>
  );
}
