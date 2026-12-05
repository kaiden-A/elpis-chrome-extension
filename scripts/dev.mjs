import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";
const noBrowser = process.argv.includes("--no-browser");

const COLORS = { server: 36, wxt: 32, dev: 33 };

/** @type {{ label: string; child: import("node:child_process").ChildProcess }[]} */
const children = [];
let stopping = false;
let exitCode = 0;

function log(label, message) {
  console.log(`\x1b[${COLORS[label] ?? 0}m[${label}]\x1b[0m ${message}`);
}

function pipe(stream, label) {
  if (!stream) return;
  const reader = createInterface({ input: stream });
  reader.on("line", (line) => {
    if (line.length) console.log(`\x1b[${COLORS[label] ?? 0}m[${label}]\x1b[0m ${line}`);
  });
}

function killTree(child) {
  if (!child.pid || child.killed) return;
  if (isWindows) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    try {
      child.kill("SIGTERM");
    } catch {
      // The process may already be gone.
    }
  }
}

function shutdown() {
  if (stopping) return;
  stopping = true;
  log("dev", "stopping server and WXT…");
  for (const entry of [...children].reverse()) killTree(entry.child);
  setTimeout(() => process.exit(exitCode), 600);
}

function start(label, command, extraEnv = {}) {
  log("dev", `starting ${label}`);
  const child = spawn(command, {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    shell: true,
    detached: !isWindows,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push({ label, child });
  pipe(child.stdout, label);
  pipe(child.stderr, label);

  child.on("error", (error) => {
    log(label, `failed to start: ${error.message}`);
    exitCode = 1;
    shutdown();
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;
    const reason = code !== null ? `code ${code}` : signal ? signal : "unknown";
    log(label, `exited (${reason})`);
    exitCode = code ?? (signal ? 1 : 0);
    shutdown();
  });

  return child;
}

async function waitForApi() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:8787/healthz", {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) {
        log("dev", "API ready at http://127.0.0.1:8787");
        return;
      }
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  log("dev", "API did not become ready; WXT is still running.");
}

process.on("SIGINT", () => {
  exitCode = 0;
  shutdown();
});
process.on("SIGTERM", () => {
  exitCode = 0;
  shutdown();
});

log("dev", "Elpis Copilot development");
log("dev", "API  http://127.0.0.1:8787");
log("dev", noBrowser ? "WXT  dev server (browser disabled)" : "WXT  dev server + browser");
log("dev", "Press Ctrl+C to stop both.");

start("server", "npm run dev:server");
start("wxt", "npm run dev:wxt", {
  ELPIS_NO_BROWSER: noBrowser ? "1" : "0",
});
void waitForApi();
