import { HubConnectionBuilder, HubConnectionState, HttpTransportType, LogLevel } from "@microsoft/signalr";
import { gameKey, readGameIdentity } from "./identity.js";
import { normalizeBackend } from "./settings.js";

const tabs = new Map();
const clients = new Map();
const version = chrome.runtime.getManifest().version;
let settings;
let installationId;
let paused;
let connection;
let queue = Promise.resolve();
let connectionState = { status: "offline", message: "Backend not configured" };

const ready = initialize();

async function initialize() {
  await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  settings = await chrome.storage.local.get(["backend", "installationId", "paused"]);
  installationId = settings.installationId ?? crypto.randomUUID();
  paused = settings.paused ?? {};
  if (!settings.installationId)
    await chrome.storage.local.set({ installationId });
}

function serial(action) {
  const operation = queue.then(() => ready).then(action);
  queue = operation.catch(() => {});
  return operation;
}

function statusFor(key) {
  const client = clients.get(key);
  const state = connectionState.status === "connected" && !client?.lastSync
    ? { status: "offline", message: "Registering game session…" }
    : connectionState;
  return { ...state, eligible: Boolean(key), paused: Boolean(paused[key]), activity: client?.activity ?? "" };
}

function publish(key) {
  for (const [tabId, tab] of tabs) {
    if (!key || key === tab.key) {
      void chrome.tabs.sendMessage(tabId, { type: "status", state: statusFor(tab.key) },
        { documentId: tab.documentId }).catch(() => {});
    }
  }
}

async function identityFor(tabId, documentId) {
  try {
    const target = documentId ? { tabId, documentIds: [documentId] } : { tabId };
    const [result] = await chrome.scripting.executeScript({ target, world: "MAIN", func: readGameIdentity });
    return result?.result ?? null;
  } catch {
    return null;
  }
}

async function verifyBackend() {
  if (!settings.backend)
    return { status: "offline", message: "Backend not configured" };

  try {
    const url = normalizeBackend(settings.backend);
    const response = await fetch(`${url}/extension/check`, {
      redirect: "error",
      signal: AbortSignal.timeout(6000)
    });
    if (response.status === 204)
      return { status: "connected", message: "Connected" };
  } catch {
    return { status: "error", message: "Cannot reach the backend." };
  }
  return { status: "error", message: "The backend did not accept the connection." };
}

async function ensureConnection() {
  if (connection?.state === HubConnectionState.Connected)
    return true;
  connectionState = await verifyBackend();
  if (connectionState.status !== "connected") {
    publish();
    return false;
  }

  const next = new HubConnectionBuilder()
    .configureLogging(LogLevel.None)
    .withUrl(`${settings.backend}/extension/hub`, {
      transport: HttpTransportType.WebSockets,
      skipNegotiation: true
    })
    .build();

  next.on("CommandsAvailable", () => void runSync(true));
  next.onclose(() => void serial(() => {
    if (connection === next) {
      connection = undefined;
      connectionState = { status: "offline", message: "Disconnected. Waiting to reconnect." };
      for (const client of clients.values())
        client.lastSync = 0;
      publish();
    }
  }).catch(() => {}));

  try {
    await next.start();
    connection = next;
    for (const client of clients.values())
      client.lastSync = 0;
    publish();
    return true;
  } catch {
    connectionState = { status: "error", message: "Could not open the command connection." };
    publish();
    return false;
  }
}

async function handleDiagnostic(key, client, command) {
  if (paused[key] || Date.parse(command.expiresAt) <= Date.now())
    return;

  const owner = tabs.get(client.tabId);
  const identity = owner && await identityFor(client.tabId, owner.documentId);
  if (!identity || gameKey(identity) !== key)
    return;

  const storageKey = `result:${command.id}`;
  const cached = (await chrome.storage.local.get(storageKey))[storageKey];
  if (!await connection.invoke("Acknowledge", client.id, command.id))
    return;

  const result = cached ?? {
    success: command.kind === "diagnostic",
    detail: command.kind === "diagnostic"
      ? `Browser ready on ${identity.worldCode} · extension ${version}`
      : "Unsupported command type."
  };
  if (!cached) {
    await chrome.storage.local.set({
      [storageKey]: { ...result, retainUntil: Date.parse(command.expiresAt) + 60_000 }
    });
  }

  await connection.invoke("Complete", client.id, command.id, result.success, result.detail);
  client.activity = result.success ? "Diagnostic completed" : "Diagnostic failed";
  publish(key);
}

async function synchronize(force = false) {
  const owners = new Map();
  for (const [id, tab] of tabs) {
    if (Date.now() - tab.seen > 40_000) {
      tabs.delete(id);
      continue;
    }
    if (!owners.has(tab.key))
      owners.set(tab.key, { ...tab, tabId: id });
  }

  for (const [key, active] of clients) {
    if (!owners.has(key)) {
      if (active.id && connection?.state === HubConnectionState.Connected)
        await connection.invoke("Unregister", active.id).catch(() => {});
      clients.delete(key);
    }
  }
  if (!owners.size) {
    const idle = connection;
    connection = undefined;
    if (idle)
      await idle.stop();
    return;
  }
  if (!await ensureConnection())
    return;

  for (const [key, owner] of owners) {
    const client = clients.get(key) ?? { lastSync: 0 };
    if (!force && Date.now() - client.lastSync < 15_000 &&
        client.documentId === owner.documentId && client.username === owner.identity.username)
      continue;

    client.tabId = owner.tabId;
    client.documentId = owner.documentId;
    client.username = owner.identity.username;
    clients.set(key, client);
    const reply = await connection.invoke("Sync", {
      ...owner.identity,
      installationId,
      version,
      paused: Boolean(paused[key])
    });
    connectionState = { status: "connected", message: "Connected" };
    client.id = reply.clientId;
    client.lastSync = Date.now();
    publish(key);
    for (const command of reply.commands)
      await handleDiagnostic(key, client, command);
  }
}

function runSync(force) {
  return serial(() => synchronize(force)).catch(() => {
    connectionState = { status: "error", message: "Could not synchronize with the backend." };
    publish();
  });
}

function rememberTab(tabId, documentId, identity) {
  if (!identity) {
    tabs.delete(tabId);
    return null;
  }

  const key = gameKey(identity);
  tabs.set(tabId, { key, documentId, identity, seen: Date.now() });
  return key;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id)
    return false;

  if (message.type === "check" && sender.url === chrome.runtime.getURL("options.html")) {
    void serial(verifyBackend).then(respond, () => respond({ message: "Could not check the backend." }));
    return true;
  }

  if (sender.url === chrome.runtime.getURL("popup.html") &&
      ["popup-status", "popup-pause"].includes(message.type)) {
    void serial(async () => {
      const identity = Number.isInteger(message.tabId) ? await identityFor(message.tabId) : null;
      if (!identity)
        return { eligible: false };

      const key = gameKey(identity);
      if (message.type === "popup-pause" && typeof message.value === "boolean") {
        const updated = { ...paused, [key]: message.value };
        await chrome.storage.local.set({ paused: updated });
        paused = updated;
        publish(key);
        void runSync(true);
      }
      return { eligible: true, paused: Boolean(paused[key]), worldCode: identity.worldCode };
    }).then(respond, () => respond(null));
    return true;
  }

  const tabId = sender.tab?.id;
  if (tabId === undefined || sender.frameId !== 0 || message.type !== "presence")
    return false;

  void serial(async () => {
    const identity = await identityFor(tabId, sender.documentId);
    const key = rememberTab(tabId, sender.documentId, identity);
    await synchronize();
    return statusFor(key);
  }).then(respond, () => {
    connectionState = { status: "error", message: "Could not synchronize with the backend." };
    respond(statusFor(tabs.get(tabId)?.key));
  });
  return true;
});

chrome.tabs.onRemoved.addListener(tabId => {
  void serial(() => tabs.delete(tabId)).then(() => runSync(false));
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.backend)
    return;
  void serial(async () => {
    const old = connection;
    connection = undefined;
    if (old)
      await old.stop();
    settings = await chrome.storage.local.get("backend");
  }).then(() => runSync(true));
});

chrome.runtime.onInstalled.addListener(() => void chrome.storage.local.remove("token"));
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name !== "sync")
    return;
  void serial(async () => {
    const storage = await chrome.storage.local.get();
    const expired = Object.keys(storage).filter(key => key.startsWith("result:") && storage[key].retainUntil < Date.now());
    if (expired.length)
      await chrome.storage.local.remove(expired);
  }).then(() => runSync(false));
});
void chrome.alarms.get("sync").then(alarm => alarm ?? chrome.alarms.create("sync", { periodInMinutes: 0.5 }));
