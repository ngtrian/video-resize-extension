/**
 * VideoResize - Background Service Worker
 * Xử lý click icon extension để Bật/Tắt nhanh theo tên miền và cập nhật trạng thái
 */

const DEFAULT_SETTINGS = {
  globalEnabled: true,
  excludedDomains: ['tiktok.com', 'facebook.com']
};

function cleanDomain(hostname) {
  if (!hostname) return '';
  let h = hostname.toLowerCase().trim();
  if (h.startsWith('www.')) {
    h = h.substring(4);
  }
  return h;
}

function getHostnameFromUrl(url) {
  try {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    return cleanDomain(u.hostname);
  } catch (e) {
    return '';
  }
}

function isDomainExcluded(hostname, excludedDomains) {
  if (!hostname || !excludedDomains || !Array.isArray(excludedDomains)) return false;
  const host = cleanDomain(hostname);
  return excludedDomains.some((d) => {
    const domain = cleanDomain(d);
    return domain && (host === domain || host.endsWith('.' + domain));
  });
}

function updateBadgeForTab(tabId, url, settings) {
  if (!tabId || !url) return;
  const hostname = getHostnameFromUrl(url);
  if (!hostname) {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    return;
  }

  const isGlobalOff = !settings.globalEnabled;
  const isSiteExcluded = isDomainExcluded(hostname, settings.excludedDomains);
  const isDisabled = isGlobalOff || isSiteExcluded;

  if (isDisabled) {
    chrome.action.setBadgeText({ tabId, text: 'OFF' }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#ef4444' }).catch(() => {});
    const title = isGlobalOff
      ? 'VideoResize: Đang tắt tổng (Mở Options để bật)'
      : `VideoResize: Đang TẮT trên ${hostname} (Nhấn để bật)`;
    chrome.action.setTitle({ tabId, title }).catch(() => {});
  } else {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({
      tabId,
      title: `VideoResize: Đang BẬT trên ${hostname} (Nhấn để tắt)`
    }).catch(() => {});
  }
}

// Lắng nghe khi click vào icon extension trên thanh công cụ
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id || !tab.url) return;

  const hostname = getHostnameFromUrl(tab.url);
  if (!hostname) return;

  chrome.storage.sync.get(DEFAULT_SETTINGS, async (settings) => {
    const globalEnabled = settings.globalEnabled !== undefined ? settings.globalEnabled : true;
    let excludedDomains = Array.isArray(settings.excludedDomains) ? [...settings.excludedDomains] : [...DEFAULT_SETTINGS.excludedDomains];

    if (!globalEnabled) {
      // Đang tắt tổng
      chrome.tabs.sendMessage(tab.id, {
        action: 'VR_SHOW_CAPSULE',
        status: 'global_off',
        domain: hostname,
        message: 'VideoResize: Đang tắt tổng (Mở Options để bật lại)'
      }).catch(() => {});
      return;
    }

    const isCurrentlyExcluded = isDomainExcluded(hostname, excludedDomains);

    if (isCurrentlyExcluded) {
      // Đang tắt cho domain này -> BẬT LẠI (xóa khỏi blacklist)
      excludedDomains = excludedDomains.filter((d) => {
        const cd = cleanDomain(d);
        return cd !== hostname && !hostname.endsWith('.' + cd);
      });

      chrome.storage.sync.set({ excludedDomains }, () => {
        updateBadgeForTab(tab.id, tab.url, { globalEnabled, excludedDomains });
        chrome.tabs.sendMessage(tab.id, {
          action: 'VR_SHOW_CAPSULE',
          status: 'enabled',
          domain: hostname,
          message: `VideoResize: Đã BẬT trên ${hostname}`
        }).catch(() => {});
      });
    } else {
      // Đang bật cho domain này -> TẮT ĐI (thêm vào blacklist)
      excludedDomains.push(hostname);

      chrome.storage.sync.set({ excludedDomains }, () => {
        updateBadgeForTab(tab.id, tab.url, { globalEnabled, excludedDomains });
        chrome.tabs.sendMessage(tab.id, {
          action: 'VR_SHOW_CAPSULE',
          status: 'disabled',
          domain: hostname,
          message: `VideoResize: Đã TẮT trên ${hostname}`
        }).catch(() => {});
      });
    }
  });
});

// Cập nhật badge khi chuyển tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab && tab.url) {
      chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
        updateBadgeForTab(tab.id, tab.url, settings);
      });
    }
  } catch (e) {}
});

// Cập nhật badge khi tab hoàn tất tải URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab && tab.url) {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
      updateBadgeForTab(tabId, tab.url, settings);
    });
  }
});

