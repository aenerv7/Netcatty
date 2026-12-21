import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { Host, TransferTask } from "../../../domain/models";
import { netcattyBridge } from "../../../infrastructure/services/netcattyBridge";
import { sftpTransferCenterStore } from "../sftpTransferCenterStore";
import { useSftpState, type SftpStateApi } from "../useSftpState";

async function mount(t: TestContext, overrides: Partial<Host> = {}, transport: "shared" | "dedicated" = "shared") {
  const host = Object.freeze({ id: "server", label: "Server", hostname: "session-host", username: "me", ...overrides }) as Host;
  const opens: Array<{ source?: string; options: NetcattySSHOptions }> = [];
  const listed: string[] = [];
  const closed: string[] = [];
  const open = (source: string | undefined, options: NetcattySSHOptions, format?: string) => {
    opens.push({ source, options });
    const sftpId = `browse-${opens.length}`;
    const fileProtocol = options.fileProtocol === "sftp" || options.sudo ? "sftp" : "scp";
    return format === "metadata" ? { sftpId, fileProtocol, sourceSessionId: source } : sftpId;
  };
  const bridge = {
    openSftp: async (options: NetcattySSHOptions, format?: string) => open(undefined, options, format),
    openSftpForSession: async (source: string, options: NetcattySSHOptions, format?: string) => open(source, options, format),
    closeSftp: async (id: string) => { closed.push(id); },
    getSftpHomeDir: async () => ({ success: true, homeDir: "/home/me" }),
    listSftp: async (_id: string, path: string) => { listed.push(path); return []; },
  };
  t.mock.method(netcattyBridge, "get", () => bridge);
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = true;
  const hosts = [host];
  let state: SftpStateApi;
  let renderer: ReactTestRenderer;
  function Probe() {
    state = useSftpState(hosts, [], [], { autoConnectLocalOnMount: false });
    return null;
  }
  t.after(async () => {
    await act(async () => renderer?.unmount());
    env.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  await act(async () => { renderer = create(<Probe />); });
  // Flush the connecting pane before resolving the simulated IPC request.
  let connecting: Promise<void>;
  await act(() => {
    connecting = state.connect("left", host, {
      initialPath: "/project", ignoreSharedCache: true,
      ...(transport === "shared" ? { sourceSessionId: "ssh" } : { reuseTransport: false }),
    });
  });
  await act(async () => connecting);
  assert.equal(state.leftPane.connection?.status, "connected", state.leftPane.error ?? undefined);
  return { get state() { return state; }, host, opens, listed, closed, bridge };
}

test("Auto reports negotiated SCP and a switch keeps the tab, path and terminal without changing the host", async (t) => {
  const h = await mount(t);
  const before = h.state.leftPane.connection!;
  assert.equal(before.fileProtocol, "scp");
  assert.equal(before.requestedFileProtocol, "auto");
  const profile = h.state.getConnectionCacheKey(before.id);
  await act(async () => h.state.switchFileProtocol("left", "sftp"));
  const after = h.state.leftPane.connection!;
  assert.equal(after.id, before.id);
  assert.equal(after.currentPath, "/project");
  assert.equal(after.fileProtocol, "sftp");
  assert.equal(after.requestedFileProtocol, "sftp");
  assert.equal(h.state.getConnectionCacheKey(after.id), profile);
  assert.equal(h.opens[1].source, "ssh");
  assert.equal(h.opens[1].options.requireExactSourceSession, true);
  assert.equal(h.opens[1].options.fileProtocol, "sftp");
  assert.equal(h.host.sftpFileProtocol, undefined);
  assert.deepEqual(h.listed, ["/project", "/project"]);
  assert.deepEqual(h.closed, ["browse-1"]);
  assert.equal(h.state.getSftpIdForConnection(after.id), "browse-2");
});

test("dedicated login remains dedicated and Auto reports the new negotiated protocol", async (t) => {
  const h = await mount(t, { sftpFileProtocol: "sftp" }, "dedicated");
  await act(async () => h.state.switchFileProtocol("left", "auto"));
  assert.equal(h.state.leftPane.connection?.fileProtocol, "scp");
  assert.equal(h.state.leftPane.connection?.requestedFileProtocol, "auto");
  assert.equal(h.opens[1].source, undefined);
  assert.equal(h.opens[1].options.reuseTransport, false);
  await act(async () => h.state.switchFileProtocol("left", "auto"));
  assert.equal(h.opens.length, 2);
});

test("switching a second pane does not change the first pane on the same host", async (t) => {
  const h = await mount(t);
  const left = h.state.leftPane.connection;
  let connecting: Promise<void>;
  await act(() => {
    connecting = h.state.connect("right", h.host, { ignoreSharedCache: true, initialPath: "/other" });
  });
  await act(async () => connecting);
  await act(async () => h.state.switchFileProtocol("right", "scp"));
  assert.equal(h.state.leftPane.connection, left);
  assert.equal(h.state.rightPane.connection?.requestedFileProtocol, "scp");
  assert.equal(h.state.rightPane.connection?.currentPath, "/other");
  assert.deepEqual(h.closed, ["browse-2"]);
});

test("a disconnect during the switch cannot resurrect the tab or leak the candidate", async (t) => {
  const h = await mount(t);
  let finish: () => void;
  const probe = new Promise<[]>(resolve => { finish = () => resolve([]); });
  t.mock.method(h.bridge, "listSftp", () => probe);
  const switching = h.state.switchFileProtocol("left", "sftp");
  await act(async () => h.state.disconnect("left"));
  finish();
  await switching;
  assert.equal(h.state.leftPane.connection, null);
  assert.deepEqual(h.closed, ["browse-1", "browse-2"]);
});

test("a transfer starting during the probe keeps the original channel", async (t) => {
  const h = await mount(t);
  const before = h.state.leftPane.connection!;
  const tasks: TransferTask[] = [];
  t.mock.method(sftpTransferCenterStore, "getSnapshot", () => ({ tasks }));
  t.mock.method(h.bridge, "listSftp", async () => {
    tasks.push({ sourceConnectionId: before.id, status: "queued" } as TransferTask);
    return [];
  });
  await assert.rejects(h.state.switchFileProtocol("left", "sftp"), /transfer/i);
  assert.equal(h.state.getSftpIdForConnection(before.id), "browse-1");
  assert.deepEqual(h.closed, ["browse-2"]);
});

test("a failed protocol probe closes only the candidate", async (t) => {
  const h = await mount(t);
  const before = h.state.leftPane.connection!;
  t.mock.method(h.bridge, "listSftp", async () => { throw new Error("Cannot list path"); });
  await act(async () => { await assert.rejects(h.state.switchFileProtocol("left", "sftp"), /Cannot list path/); });
  assert.equal(h.state.getSftpIdForConnection(before.id), "browse-1");
  assert.equal(h.state.leftPane.connection, before);
  assert.deepEqual(h.closed, ["browse-2"]);
});

test("switching cannot interrupt a transfer on this connection", async (t) => {
  const h = await mount(t);
  const task = { targetConnectionId: h.state.leftPane.connection!.id, status: "transferring" } as TransferTask;
  t.mock.method(sftpTransferCenterStore, "getSnapshot", () => ({ tasks: [task] }));
  await assert.rejects(h.state.switchFileProtocol("left", "sftp"), /transfer/i);
  assert.equal(h.opens.length, 1);
  assert.deepEqual(h.closed, []);
});

test("sudo sessions cannot switch to SCP", async (t) => {
  const h = await mount(t, { sftpSudo: true });
  await assert.rejects(h.state.switchFileProtocol("left", "scp"), /sudo/i);
  assert.equal(h.opens.length, 1);
  assert.deepEqual(h.closed, []);
});
