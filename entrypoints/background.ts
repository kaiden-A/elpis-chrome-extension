export const PENDING_SELECTION_KEY = "elpis:pendingSelection";

type PendingSelection = {
  text: string;
  url: string;
  title: string;
  at: number;
};

function createSelectionMenu() {
  browser.contextMenus.removeAll(() => {
    browser.contextMenus.create({
      id: "elpis-selection",
      title: 'Ask Elpis about "%s"',
      contexts: ["selection"],
    });
  });
}

export default defineBackground(() => {
  void browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error("Could not configure the side panel", error));

  browser.runtime.onInstalled.addListener(createSelectionMenu);
  browser.runtime.onStartup.addListener(createSelectionMenu);

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== "elpis-selection" || !tab?.id) return;
    const pending: PendingSelection = {
      text: info.selectionText ?? "",
      url: info.pageUrl ?? tab.url ?? "",
      title: tab.title ?? "",
      at: Date.now(),
    };
    await browser.storage.session.set({ [PENDING_SELECTION_KEY]: pending });
    try {
      await browser.sidePanel.open({ tabId: tab.id });
    } catch (error) {
      console.error("Could not open the side panel", error);
    }
  });

  browser.commands.onCommand.addListener(async (command) => {
    if (command !== "open-elpis") return;
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.windowId) return;
    try {
      await browser.sidePanel.open({ windowId: tab.windowId });
    } catch (error) {
      console.error("Could not open the side panel", error);
    }
  });
});
