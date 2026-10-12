/**
 * Quản lý Cài đặt VideoResize (Options Page)
 */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const DEFAULT_SETTINGS = {
    globalEnabled: true,
    excludedDomains: ['tiktok.com', 'facebook.com']
  };

  const globalToggle = document.getElementById('globalToggle');
  const globalStatusText = document.getElementById('globalStatusText');
  const addDomainForm = document.getElementById('addDomainForm');
  const domainInput = document.getElementById('domainInput');
  const domainList = document.getElementById('domainList');
  const emptyListState = document.getElementById('emptyListState');
  const saveToast = document.getElementById('saveToast');

  let currentSettings = { ...DEFAULT_SETTINGS };
  let toastTimer = null;

  function showToast(message = 'Đã lưu cài đặt') {
    if (!saveToast) return;
    saveToast.textContent = message;
    saveToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      saveToast.classList.remove('show');
    }, 2000);
  }

  function cleanDomainInput(raw) {
    if (!raw) return '';
    let val = raw.trim().toLowerCase();
    // Bỏ protocol
    val = val.replace(/^https?:\/\//i, '');
    // Bỏ path/query
    val = val.split('/')[0].split('?')[0].split('#')[0];
    // Bỏ port nếu có
    val = val.split(':')[0];
    // Bỏ tiền tố www.
    if (val.startsWith('www.')) {
      val = val.substring(4);
    }
    return val;
  }

  function updateToggleUI(enabled) {
    globalToggle.checked = enabled;
    if (enabled) {
      globalStatusText.textContent = 'Đang bật';
      globalStatusText.className = 'status-label status-enabled';
    } else {
      globalStatusText.textContent = 'Đang tắt';
      globalStatusText.className = 'status-label status-disabled';
    }
  }

  function renderDomainList(domains) {
    domainList.innerHTML = '';

    if (!domains || domains.length === 0) {
      emptyListState.style.display = 'block';
      return;
    }

    emptyListState.style.display = 'none';

    domains.forEach((domain) => {
      const item = document.createElement('div');
      item.className = 'domain-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'domain-name';
      nameSpan.textContent = domain;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'domain-remove-btn';
      removeBtn.title = `Xóa ${domain} khỏi danh sách loại trừ`;
      removeBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      `;

      removeBtn.addEventListener('click', () => {
        removeDomain(domain);
      });

      item.appendChild(nameSpan);
      item.appendChild(removeBtn);
      domainList.appendChild(item);
    });
  }

  function loadSettings() {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
      currentSettings = {
        globalEnabled: items.globalEnabled !== undefined ? items.globalEnabled : true,
        excludedDomains: Array.isArray(items.excludedDomains) ? items.excludedDomains : DEFAULT_SETTINGS.excludedDomains
      };

      updateToggleUI(currentSettings.globalEnabled);
      renderDomainList(currentSettings.excludedDomains);
    });
  }

  function saveSettings(callback) {
    chrome.storage.sync.set(currentSettings, () => {
      showToast('Đã lưu thay đổi');
      if (typeof callback === 'function') callback();
    });
  }

  function addDomain(domain) {
    const clean = cleanDomainInput(domain);
    if (!clean) return;

    if (!currentSettings.excludedDomains.includes(clean)) {
      currentSettings.excludedDomains.push(clean);
      saveSettings(() => {
        renderDomainList(currentSettings.excludedDomains);
        domainInput.value = '';
      });
    } else {
      showToast('Tên miền đã tồn tại trong danh sách');
      domainInput.value = '';
    }
  }

  function removeDomain(domain) {
    currentSettings.excludedDomains = currentSettings.excludedDomains.filter((d) => d !== domain);
    saveSettings(() => {
      renderDomainList(currentSettings.excludedDomains);
    });
  }

  // Sự kiện Toggle tổng
  globalToggle.addEventListener('change', () => {
    currentSettings.globalEnabled = globalToggle.checked;
    updateToggleUI(currentSettings.globalEnabled);
    saveSettings();
  });

  // Sự kiện Form thêm tên miền
  addDomainForm.addEventListener('submit', (e) => {
    e.preventDefault();
    addDomain(domainInput.value);
  });

  // Khởi tạo
  loadSettings();
});

