/**
 * VideoResize - Background Service Worker
 * Xử lý click icon extension để Bật/Tắt nhanh theo tên miền và cập nhật icon xám (grayscale)
 */

const LOCKED_DEFAULT_DOMAINS = ['tiktok.com', 'facebook.com'];

const DEFAULT_SETTINGS = {
  globalEnabled: true,
  excludedDomains: ['tiktok.com', 'facebook.com']
};

const ICONS_COLOR = {
  16: '/icons/icon16.png',
  48: '/icons/icon48.png',
  128: '/icons/icon128.png'
};

const ICONS_GRAY = {
  16: '/icons/icon16-gray.png',
  48: '/icons/icon48-gray.png',
  128: '/icons/icon128-gray.png'
};

function cleanDomain(hostname) {
  if (!hostname) return '';
  let h = hostname.toLowerCase().trim();
  if (h.startsWith('www.')) {
    h = h.substring(4);
  }
  return h;
}

function isSupportedUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol);
  } catch (e) {
    return false;
  }
}

function getHostnameFromUrl(url) {
  if (!isSupportedUrl(url)) return '';
  try {
    const u = new URL(url);
    return cleanDomain(u.hostname);
  } catch (e) {
    return '';
  }
}

function isDomainExcluded(hostname, excludedDomains) {
  if (!hostname) return false;
  const host = cleanDomain(hostname);
  // Luôn loại trừ nếu nằm trong danh sách mặc định cố định
  if (LOCKED_DEFAULT_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
    return true;
  }
  if (!excludedDomains || !Array.isArray(excludedDomains)) return false;
  return excludedDomains.some((d) => {
    const domain = cleanDomain(d);
    return domain && (host === domain || host.endsWith('.' + domain));
  });
}

function isLockedDomain(hostname) {
  if (!hostname) return false;
  const host = cleanDomain(hostname);
  return LOCKED_DEFAULT_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
}

/**
 * Cập nhật giao diện Icon và Title cho một tab cụ thể
 */
async function updateTabAppearance(tabId, url, settings) {
  if (!tabId) return;

  chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});

  if (!isSupportedUrl(url)) {
    // Trang hệ thống edge://, chrome://, about: -> dùng cơ chế disable mặc định mà trình duyệt tự gán xám
    chrome.action.disable(tabId).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'VideoResize: Không thể hoạt động trên trang hệ thống này' }).catch(() => {});
    return;
  }

  // Trên trang web thông thường: bật lại action để người dùng có thể click Bật/Tắt
  chrome.action.enable(tabId).catch(() => {});

  const hostname = getHostnameFromUrl(url);
  const isGlobalOff = !settings.globalEnabled;
  const isSiteExcluded = hostname ? isDomainExcluded(hostname, settings.excludedDomains) : true;
  const isDisabled = isGlobalOff || isSiteExcluded;

  if (isDisabled) {
    chrome.action.setIcon({ tabId, path: ICONS_GRAY }).catch((err) => {
      console.warn('[VideoResize] setIcon gray error:', err);
    });
    let title = 'VideoResize: Không hoạt động trên trang này';
    if (isGlobalOff) {
      title = 'VideoResize: Đang tắt tổng (Mở Cài đặt để bật lại)';
    } else if (isLockedDomain(hostname)) {
      title = `VideoResize: ${hostname} thuộc danh sách loại trừ mặc định`;
    } else if (hostname) {
      title = `VideoResize: Đang TẮT trên ${hostname} (Nhấn để bật)`;
    }
    chrome.action.setTitle({ tabId, title }).catch(() => {});
  } else {
    chrome.action.setIcon({ tabId, path: ICONS_COLOR }).catch((err) => {
      console.warn('[VideoResize] setIcon color error:', err);
    });
    chrome.action.setTitle({
      tabId,
      title: `VideoResize: Đang BẬT trên ${hostname} (Nhấn để tắt)`
    }).catch(() => {});
  }
}

function updateAllTabs() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
    // Nếu tắt tổng, đổi cả icon mặc định toàn cục
    if (!settings.globalEnabled) {
      chrome.action.setIcon({ path: ICONS_GRAY }).catch(() => {});
    } else {
      chrome.action.setIcon({ path: ICONS_COLOR }).catch(() => {});
    }

    chrome.tabs.query({}, (tabs) => {
      if (tabs && Array.isArray(tabs)) {
        tabs.forEach((tab) => {
          if (tab && tab.id) {
            updateTabAppearance(tab.id, tab.url, settings);
          }
        });
      }
    });
  });
}

// Lắng nghe khi click vào icon extension trên thanh công cụ
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  const url = tab.url || '';
  if (!isSupportedUrl(url)) return;

  const hostname = getHostnameFromUrl(url);
  if (!hostname) return;

  chrome.storage.sync.get(DEFAULT_SETTINGS, async (settings) => {
    const globalEnabled = settings.globalEnabled !== undefined ? settings.globalEnabled : true;
    let excludedDomains = Array.isArray(settings.excludedDomains) ? [...settings.excludedDomains] : [...DEFAULT_SETTINGS.excludedDomains];

    LOCKED_DEFAULT_DOMAINS.forEach((d) => {
      if (!excludedDomains.includes(d)) excludedDomains.push(d);
    });

    if (!globalEnabled) {
      chrome.tabs.sendMessage(tab.id, {
        action: 'VR_SHOW_CAPSULE',
        status: 'global_off',
        domain: hostname,
        message: 'VideoResize: Đang tắt tổng (Mở Options để bật lại)'
      }).catch(() => {});
      return;
    }

    if (isLockedDomain(hostname)) {
      chrome.tabs.sendMessage(tab.id, {
        action: 'VR_SHOW_CAPSULE',
        status: 'warning',
        domain: hostname,
        message: `VideoResize: ${hostname} nằm trong danh sách loại trừ mặc định`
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
        // Cập nhật icon tab sang MÀU ngay lập tức
        chrome.action.setIcon({ tabId: tab.id, path: ICONS_COLOR }).catch(() => {});
        chrome.action.setTitle({ tabId: tab.id, title: `VideoResize: Đang BẬT trên ${hostname} (Nhấn để tắt)` }).catch(() => {});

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
        // Cập nhật icon tab sang XÁM ngay lập tức
        chrome.action.setIcon({ tabId: tab.id, path: ICONS_GRAY }).catch(() => {});
        chrome.action.setTitle({ tabId: tab.id, title: `VideoResize: Đang TẮT trên ${hostname} (Nhấn để bật)` }).catch(() => {});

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

// Cập nhật icon khi chuyển tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab) {
      chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
        updateTabAppearance(tab.id, tab.url, settings);
      });
    }
  } catch (e) {}
});

// Cập nhật icon khi tab tải hoặc đổi URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab) {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
      updateTabAppearance(tabId, tab.url, settings);
    });
  }
});

// Lắng nghe thay đổi storage từ trang Options để cập nhật icon tức thì
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync') {
    updateAllTabs();
  }
});

// Khởi chạy cập nhật trạng thái icon cho tất cả các tab khi service worker thức dậy
updateAllTabs();
