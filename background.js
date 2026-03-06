// WebRuler Background Service Worker
// Manages extension state and communication

let isEnabled = false;
let currentMode = 'distance'; // 'distance' | 'measure'

// Initialize state from storage
chrome.storage.local.get(['enabled', 'mode'], (result) => {
  isEnabled = result.enabled || false;
  currentMode = result.mode || 'distance';
  updateBadge();
});

// Update badge based on state
function updateBadge() {
  if (!isEnabled) {
    chrome.action.setBadgeText({ text: '' });
    return;
  }
  const badgeText = currentMode === 'distance' ? 'D' : 'M';
  chrome.action.setBadgeText({ text: badgeText });
  chrome.action.setBadgeBackgroundColor({
    color: currentMode === 'distance' ? '#4A90D9' : '#4CAF50'
  });
}

// Handle messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATE') {
    sendResponse({ enabled: isEnabled, mode: currentMode });
  } else if (message.type === 'SET_STATE') {
    isEnabled = message.enabled;
    if (message.mode) {
      currentMode = message.mode;
    }
    chrome.storage.local.set({ enabled: isEnabled, mode: currentMode });
    updateBadge();

    // Notify all tabs
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        chrome.tabs.sendMessage(tab.id, {
          type: 'STATE_CHANGED',
          enabled: isEnabled,
          mode: currentMode
        }).catch(() => {
          // Tab might not have content script loaded
        });
      });
    });

    sendResponse({ success: true });
  }
  return true; // Keep message channel open for async response
});

// Handle extension icon click (toggle state)
chrome.action.onClicked.addListener((tab) => {
  isEnabled = !isEnabled;
  chrome.storage.local.set({ enabled: isEnabled, mode: currentMode });
  updateBadge();

  chrome.tabs.sendMessage(tab.id, {
    type: 'STATE_CHANGED',
    enabled: isEnabled,
    mode: currentMode
  }).catch(() => {});
});
