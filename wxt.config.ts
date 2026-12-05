import { defineConfig } from "wxt";

const noBrowser = process.env.ELPIS_NO_BROWSER === "1";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  webExt: noBrowser ? { disabled: true } : undefined,
  manifest: {
    name: "Elpis Copilot",
    description: "A page-aware AI copilot with native, generative interfaces.",
    version: "0.1.0",
    permissions: [
      "storage",
      "scripting",
      "activeTab",
      "contextMenus",
      "identity",
    ],
    host_permissions: [
      "http://127.0.0.1:8787/*",
      "http://localhost:8787/*",
    ],
    optional_host_permissions: [
      "http://*/*",
      "https://*/*",
    ],
    commands: {
      "open-elpis": {
        suggested_key: {
          default: "Ctrl+Shift+E",
          mac: "Command+Shift+E",
        },
        description: "Open Elpis Copilot",
      },
    },
    action: {
      default_title: "Open Elpis Copilot",
    },
  },
});
