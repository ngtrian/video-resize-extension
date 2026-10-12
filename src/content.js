(() => {
  'use strict';

  console.log('[VideoResize] Extension loaded (v1.8.4)');

  // SVG Icons Tinh tế & Tối giản
  const SVG_RESIZE_ARROW = `
    <svg viewBox="0 0 24 24">
      <path d="M15 19l4 0l0 -4"></path>
      <path d="M19 19l-6 -6"></path>
      <path d="M9 5l-4 0l0 4"></path>
      <path d="M5 5l6 6"></path>
    </svg>
  `;

  const SVG_PIN = `
    <svg viewBox="0 0 24 24">
      <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/>
    </svg>
  `;

  const SVG_PIP = `
    <svg viewBox="0 0 24 24">
      <path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z"/>
    </svg>
  `;

  const SVG_RETURN = `
    <svg viewBox="0 0 24 24">
      <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/>
    </svg>
  `;

  const videoInstances = new WeakMap();
  const activeControllers = new Set();
  const isInsideIframe = window.self !== window.top;

  const LOCKED_DEFAULT_DOMAINS = ['tiktok.com', 'facebook.com'];

  const DEFAULT_SETTINGS = {
    globalEnabled: true,
    excludedDomains: ['tiktok.com', 'facebook.com']
  };

  function cleanDomain(hostname) {
    if (!hostname) return '';
    let h = hostname.toLowerCase().trim();
    if (h.startsWith('www.')) h = h.substring(4);
    return h;
  }

  function isDomainExcluded(hostname, excludedDomains) {
    if (!hostname) return false;
    const host = cleanDomain(hostname);
    if (LOCKED_DEFAULT_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
      return true;
    }
    if (!excludedDomains || !Array.isArray(excludedDomains)) return false;
    return excludedDomains.some((d) => {
      const domain = cleanDomain(d);
      return domain && (host === domain || host.endsWith('.' + domain));
    });
  }

  let capsuleEl = null;
  let capsuleTimer = null;

  /**
   * Hiển thị Title Capsule hành động khi nhấn Bật/Tắt nhanh trên icon extension
   */
  function showCapsuleToast(data) {
    if (isInsideIframe) return;

    if (!capsuleEl) {
      capsuleEl = document.createElement('div');
      capsuleEl.className = 'vr-toast-capsule';
      capsuleEl.innerHTML = `
        <span class="vr-capsule-dot"></span>
        <span class="vr-capsule-text"></span>
      `;
      (document.body || document.documentElement).appendChild(capsuleEl);
    }

    const dot = capsuleEl.querySelector('.vr-capsule-dot');
    const text = capsuleEl.querySelector('.vr-capsule-text');

    dot.className = 'vr-capsule-dot';
    if (data.status === 'enabled') {
      dot.classList.add('vr-dot-enabled');
    } else if (data.status === 'disabled') {
      dot.classList.add('vr-dot-disabled');
    } else {
      dot.classList.add('vr-dot-warning');
    }

    text.textContent = data.message || 'VideoResize';

    // Buộc trình duyệt reflow để kích hoạt hiệu ứng mượt mà
    void capsuleEl.offsetWidth;
    capsuleEl.classList.add('vr-capsule-visible');

    clearTimeout(capsuleTimer);
    capsuleTimer = setTimeout(() => {
      if (capsuleEl) {
        capsuleEl.classList.remove('vr-capsule-visible');
      }
    }, 2200);
  }

  /**
   * Kiểm tra xem thẻ cha có phải là container chuyên biệt của video/player hay không
   */
  function isPlayerContainer(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.classList?.contains('vr-video-wrapper')) return true;

    const tag = el.tagName.toLowerCase();
    // Các thẻ cấu trúc trang web không bao giờ là player wrapper
    if (['article', 'section', 'main', 'aside', 'nav', 'header', 'footer', 'form', 'table', 'p', 'li', 'ul', 'ol', 'details', 'body', 'html'].includes(tag)) {
      return false;
    }

    const classStr = typeof el.className === 'string' ? el.className : (el.getAttribute?.('class') || '');
    const idStr = typeof el.id === 'string' ? el.id : (el.getAttribute?.('id') || '');
    const idClass = `${classStr} ${idStr}`.toLowerCase();

    // Không được là các container cấu trúc lớn chứa cả trang
    if (/main-container|page-container|site-content|layout-container|app-container|content-wrapper|page-wrapper/.test(idClass)) {
      return false;
    }

    // Nếu thẻ chứa nhiều nội dung văn bản / khối bài viết khác
    if (el.querySelector('h1, h2, h3, h4, h5, h6, article, section, form, table, nav, ul, ol')) {
      return false;
    }

    // Nhận diện qua class / id đặc trưng của player
    if (/player|video|media|stream|embed|viewport|screen|dmp_|hls|clappr|shaka|vjs|plyr/.test(idClass)) {
      return true;
    }

    // Kiểm tra kích thước: nếu thẻ cha to hơn thẻ video quá nhiều, không phải wrapper của riêng video
    const v = el.querySelector('video');
    if (v) {
      const vRect = v.getBoundingClientRect();
      const cRect = el.getBoundingClientRect();
      if (vRect.width > 0 && cRect.width > vRect.width * 1.35) return false;
      if (vRect.height > 0 && cRect.height > vRect.height * 1.5) return false;
    }

    return true;
  }

  /**
   * Tìm Player wrapper tối ưu (YouTube, X.com, Dailymotion, HLS.js, HTML5 player...)
   */
  function getBestTarget(video) {
    // 1. YouTube Player
    const ytPlayer = video.closest('#movie_player, .html5-video-player, ytd-player');
    if (ytPlayer) return ytPlayer;

    // 2. X.com (Twitter): ưu tiên trọn vẹn container component của player
    const xPlayer = video.closest('[data-testid="videoComponent"], [data-testid="videoPlayer"]');
    if (xPlayer) return xPlayer;

    // 3. Các player HTML5 thông dụng theo class cụ thể (bao gồm HLS, Plyr, Video.js, DPlayer, Shaka...)
    const genericPlayer = video.closest(
      '.video-js, .plyr, .dplayer, .jwplayer, .artplayer, .xgplayer, .flowplayer, .fp-player, ' +
      '.mejs__container, .clappr, media-controller, mux-player, [data-player], .vp-video-wrapper, ' +
      '.shaka-video-container, .hls-player, [class*="hls-player"], [class*="dmp_Player"]'
    );
    if (genericPlayer) return genericPlayer;

    // 4. Thuật toán leo ngược DOM từ v1.5.5 (hoạt động tối ưu trên Dailymotion, web phim, HLS player)
    // Tìm player wrapper chứa toàn bộ giao diện điều khiển (play/pause, progress bar)
    const vRect = video.getBoundingClientRect();
    let current = video.parentElement;
    let best = null;
    let depth = 0;

    while (current && depth < 5) {
      if (current.tagName === 'BODY' || current.tagName === 'HTML') break;

      const tag = current.tagName.toLowerCase();
      if (['article', 'section', 'main', 'aside', 'nav', 'header', 'footer', 'form', 'table', 'p'].includes(tag)) break;

      const cRect = current.getBoundingClientRect();
      // Nếu phần tử cha to hơn thẻ video quá nhiều (chứa cả danh sách tập, comment, sidebar), dừng lại
      if (vRect.width > 0 && cRect.width > vRect.width * 1.35) break;
      if (vRect.height > 0 && cRect.height > vRect.height * 1.5) break;

      const classStr = typeof current.className === 'string' ? current.className : (current.getAttribute?.('class') || '');
      const idStr = typeof current.id === 'string' ? current.id : (current.getAttribute?.('id') || '');

      const isPlayer = /player|video-wrap|vjs-|plyr|dplayer|jwplayer|artplayer|xgplayer|media-player|dmp_|hls|clappr|shaka|flowplayer/i.test(
        classStr + ' ' + idStr
      );
      if (isPlayer) {
        best = current;
      }
      current = current.parentElement;
      depth++;
    }

    if (best) return best;

    // 5. Thẻ cha trực tiếp nếu là wrapper hợp lệ
    if (video.parentElement && isPlayerContainer(video.parentElement)) {
      return video.parentElement;
    }

    // Fallback an toàn: Trả về chính video (sẽ được tự động bọc bằng .vr-video-wrapper)
    return video;
  }

  /**
   * Controller quản lý tay nắm, viền cạnh và chế độ nổi
   */
  class VideoResizeController {
    constructor(video) {
      this.video = video;
      this.target = getBestTarget(video);

      // Nếu target là chính thẻ video (standalone video không có player wrapper riêng),
      // tự động bọc bằng .vr-video-wrapper để hiển thị đầy đủ handle, drag zone & controls
      if (this.target === this.video) {
        if (this.video.parentElement?.classList?.contains('vr-video-wrapper')) {
          this.target = this.video.parentElement;
          this.isWrapped = true;
        } else if (this.video.parentNode) {
          this.originalVideoCssText = this.video.style.cssText;
          const wrapper = document.createElement('div');
          wrapper.className = 'vr-video-wrapper';
          const comp = window.getComputedStyle(this.video);
          const vStyle = this.video.style;

          // 1. Đồng bộ display: block hoặc inline-block
          const displayVal = comp.display === 'inline' ? 'inline-block' : comp.display;
          wrapper.style.display = displayVal;

          // 2. Chuyển margin của video sang wrapper để giữ nguyên căn giữa (margin: 0 auto) hoặc khoảng cách
          if (displayVal === 'block') {
            const isCentered = comp.marginLeft === comp.marginRight && parseFloat(comp.marginLeft) > 0;
            if (isCentered) {
              wrapper.style.marginLeft = 'auto';
              wrapper.style.marginRight = 'auto';
            } else {
              wrapper.style.marginLeft = comp.marginLeft;
              wrapper.style.marginRight = comp.marginRight;
            }
          } else {
            wrapper.style.marginLeft = comp.marginLeft;
            wrapper.style.marginRight = comp.marginRight;
          }
          wrapper.style.marginTop = comp.marginTop;
          wrapper.style.marginBottom = comp.marginBottom;

          // 3. Bảo toàn kích thước ngang (width / maxWidth / minWidth)
          // Ưu tiên inline width (ví dụ style="width: 80%" trên HLS.js demo)
          if (vStyle.width) {
            wrapper.style.width = vStyle.width;
          } else if (this.video.getAttribute('width')) {
            const attrW = this.video.getAttribute('width');
            wrapper.style.width = attrW.endsWith('%') || attrW.endsWith('px') ? attrW : `${attrW}px`;
          } else if (displayVal !== 'block') {
            wrapper.style.width = `${this.video.offsetWidth}px`;
          }

          if (vStyle.maxWidth) wrapper.style.maxWidth = vStyle.maxWidth;
          if (vStyle.minWidth) wrapper.style.minWidth = vStyle.minWidth;
          if (comp.float && comp.float !== 'none') wrapper.style.float = comp.float;
          if (comp.clear && comp.clear !== 'none') wrapper.style.clear = comp.clear;

          // 4. Chèn wrapper vào đúng vị trí và chuyển video vào trong
          this.video.parentNode.insertBefore(wrapper, this.video);
          wrapper.appendChild(this.video);

          // 5. Ép video khớp 100% với wrapper (loại bỏ lề thừa và lệch góc)
          this.video.style.setProperty('width', '100%', 'important');
          this.video.style.setProperty('height', 'auto', 'important');
          this.video.style.setProperty('margin', '0', 'important');
          this.video.style.setProperty('max-width', '100%', 'important');
          this.video.style.setProperty('display', 'block', 'important');

          this.target = wrapper;
          this.isWrapped = true;

          // 6. Theo dõi thay đổi thuộc tính style từ script của trang (như dropdown chọn cỡ video trên HLS.js demo)
          if (window.MutationObserver) {
            this.videoStyleObserver = new MutationObserver(() => {
              if (!this.isFloating && this.video && this.target === wrapper) {
                const newWidth = this.video.style.width;
                if (newWidth && newWidth !== '100%') {
                  wrapper.style.width = newWidth;
                  this.video.style.setProperty('width', '100%', 'important');
                }
              }
            });
            this.videoStyleObserver.observe(this.video, { attributes: true, attributeFilter: ['style', 'width'] });
          }
        }
      }

      this.isFloating = false;
      this.isPinned = false;
      this.isResizing = false;
      this.isMoving = false;

      // Tọa độ tính toán cho chế độ bám trang (cuộn trang vẫn trôi theo)
      this.viewportTop = 0;
      this.viewportLeft = 0;
      this.pinnedViewportTop = 0;
      this.pinnedViewportLeft = 0;
      this.cbOffsetX = 0;
      this.cbOffsetY = 0;
      this.initialScrollY = 0;
      this.initialScrollX = 0;
      this.moveStartScreenX = 0;
      this.moveStartScreenY = 0;
      this.resizeStartScreenX = 0;
      this.resizeStartScreenY = 0;

      this.scrollContainer = null;
      this.placeholder = null;
      this.handle = null;
      this.dragZone = null;
      this.pipBtn = null;
      this.pinBtn = null;
      this.returnBtn = null;
      this.hideTimer = null;
      this.resizeZones = [];
      this.resizeGesture = null;
      this.moveGesture = null;
      this.originalStyles = {};
      this.originalStyleText = '';
      this.originalInnerStyles = null;
      this.initialRect = null;
      this.elevatedAncestors = [];
      this.hiddenCinematics = [];
      this.hiddenBackdrops = [];

      this.scrollHandler = () => this.onPageScroll();

      if (this.video) {
        this.video.addEventListener('enterpictureinpicture', () => {
          if (this.pipBtn) {
            this.pipBtn.classList.add('is-pip');
            this.pipBtn.title = 'Thoát Picture-in-Picture';
          }
        });
        this.video.addEventListener('leavepictureinpicture', () => {
          if (this.pipBtn) {
            this.pipBtn.classList.remove('is-pip');
            this.pipBtn.title = 'Picture-in-Picture (Cửa sổ nổi hệ thống)';
          }
        });
      }

      this.initHandle();
      this.bindHoverEvents();
      activeControllers.add(this);
    }

    initHandle() {
      const compPos = window.getComputedStyle(this.target).position;
      if (compPos === 'static') {
        this.target.style.position = 'relative';
      }

      const oldHandle = this.target.querySelector(':scope > .vr-handle');
      if (oldHandle) oldHandle.remove();

      this.handle = document.createElement('div');
      this.handle.className = 'vr-handle';
      this.handle.title = 'Kéo góc để đổi kích cỡ & làm nổi video';
      this.handle.innerHTML = SVG_RESIZE_ARROW;

      this.target.appendChild(this.handle);

      this.handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.onResizePointerDown(e);
      });
      this.handle.addEventListener('mousedown', (e) => e.stopPropagation());
      this.handle.addEventListener('click', (e) => e.stopPropagation());
      this.handle.addEventListener('pointermove', (e) => this.onResizePointerMove(e));
      this.handle.addEventListener('pointerup', (e) => this.onResizePointerUp(e));
      this.handle.addEventListener('pointercancel', (e) => this.onResizePointerUp(e));

      // Mép/corner luôn hoạt động, kể cả trước khi video thành cửa sổ nổi.
      this.createDragZone();
      this.createResizeZones();
    }

    bindHoverEvents() {
      const EDGE_THRESHOLD = 35;

      const checkPointer = (e) => {
        if (!this.target.isConnected) return;
        const rect = this.target.getBoundingClientRect();

        if (rect.width < 100 || rect.height < 60) return;

        const isInsideOrNear =
          e.clientX >= rect.left - EDGE_THRESHOLD &&
          e.clientX <= rect.right + EDGE_THRESHOLD &&
          e.clientY >= rect.top - EDGE_THRESHOLD &&
          e.clientY <= rect.bottom + EDGE_THRESHOLD;

        if (isInsideOrNear) {
          this.showHandle();
          this.showControls();
          this.resetHideTimer();
        } else if (!this.isResizing && !this.isMoving) {
          this.hideHandle();
          this.hideControls();
        }
      };

      this.hoverHandler = checkPointer;
      window.addEventListener('mousemove', this.hoverHandler, { passive: true });
    }

    showHandle() {
      if (this.handle && !document.fullscreenElement) {
        this.handle.classList.add('vr-visible');
      }
    }

    hideHandle() {
      if (this.handle && !this.isResizing) {
        this.handle.classList.remove('vr-visible');
      }
    }

    showControls() {
      if (!document.fullscreenElement) {
        this.target.classList.add('vr-controls-visible');
      }
    }

    hideControls() {
      if (!this.isMoving) this.target.classList.remove('vr-controls-visible');
    }

    resetHideTimer() {
      clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => {
        if (!this.isResizing && !this.isMoving) {
          this.hideHandle();
          this.hideControls();
        }
      }, 2500);
    }

    destroy() {
      if (this.isFloating) {
        this.restoreOriginal();
      }
      if (this.handle) {
        this.handle.remove();
        this.handle = null;
      }
      if (this.dragZone) {
        this.dragZone.remove();
        this.dragZone = null;
      }
      if (this.resizeZones && this.resizeZones.length) {
        this.resizeZones.forEach((z) => z.remove());
        this.resizeZones = [];
      }
      if (this.isWrapped && this.target && this.target.classList.contains('vr-video-wrapper')) {
        if (this.video && this.target.parentNode) {
          this.target.parentNode.insertBefore(this.video, this.target);
          this.target.remove();
        }
      }
      if (this.video) {
        videoInstances.delete(this.video);
      }
    }

    /**
     * Lấy tỉ lệ khung hình thực tế của video (16:9, 21:9 cinematic, 4:3)
     * Tránh tuyệt đối việc hộp chứa bị thừa vùng đen mờ phía sau
     */
    getAspectRatio() {
      if (this.video && this.video.videoWidth > 0 && this.video.videoHeight > 0) {
        return this.video.videoWidth / this.video.videoHeight;
      }
      const vRect = this.video ? this.video.getBoundingClientRect() : null;
      if (vRect && vRect.width > 0 && vRect.height > 0) {
        return vRect.width / vRect.height;
      }
      const tRect = this.target.getBoundingClientRect();
      if (tRect.width > 0 && tRect.height > 0) {
        return tRect.width / tRect.height;
      }
      return 16 / 9;
    }

    /**
     * Tìm container cuộn chứa video (Twitch, Discord web, SPA...) hoặc window (YouTube)
     */
    getScrollContainer() {
      let cur = this.target?.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const comp = window.getComputedStyle(cur);
        if (/(auto|scroll)/.test(comp.overflowY) || /(auto|scroll)/.test(comp.overflowX)) {
          return cur;
        }
        cur = cur.parentElement;
      }
      return window;
    }

    /**
     * Lấy toạ độ cuộn hiện tại theo scroll container hoặc window
     */
    getScrollOffsets() {
      if (this.scrollContainer && this.scrollContainer !== window) {
        return {
          x: this.scrollContainer.scrollLeft,
          y: this.scrollContainer.scrollTop
        };
      }
      return {
        x: window.scrollX,
        y: window.scrollY
      };
    }

    /**
     * Kích hoạt chế độ nổi
     * QUAN TRỌNG: KHÔNG reparent thẻ target ra body để tránh YouTube ngắt kết nối giải mã video!
     */
    enterFloatingMode() {
      if (this.isFloating) return;

      const rect = this.target.getBoundingClientRect();
      const comp = window.getComputedStyle(this.target);

      // Lưu nguyên trạng inline style của player và các phần tử YouTube.
      // Khôi phục từng property bằng removeProperty có thể làm mất style gốc
      // do YouTube đặt inline trong lúc phát video.
      this.originalStyleText = this.target.style.cssText;
      this.originalInnerStyles = {
        video: this.video ? { element: this.video, cssText: this.video.style.cssText } : null,
        containers: Array.from(this.target.querySelectorAll(
          '.html5-video-container, .xgplayer, .xgplayer-video, .xgplayer-video-wrap, xg-video-container, ' +
          '.plyr__video-wrapper, .jw-media, .dplayer-video-wrap, .art-video-player, ' +
          '[class*="DivBasicPlayerWrapper"], [class*="DivPlayerWrapper"], ' +
          '[class*="DivVideoContainer"], [class*="DivPlayerContainer"], [class*="VideoContainer"]'
        )).map((element) => ({
          element,
          cssText: element.style.cssText
        })),
        controls: (() => {
          const element = this.target.querySelector('.ytp-chrome-bottom');
          return element ? { element, cssText: element.style.cssText } : null;
        })()
      };

      this.originalStyles = {
        position: this.target.style.position,
        top: this.target.style.top,
        left: this.target.style.left,
        width: this.target.style.width,
        height: this.target.style.height,
        zIndex: this.target.style.zIndex,
        boxShadow: this.target.style.boxShadow,
        borderRadius: this.target.style.borderRadius,
        margin: this.target.style.margin
      };

      // 1. Quản lý giữ chỗ trong DOM
      // Trên YouTube, khung cha (#player-container-inner) đã có sẵn tỉ lệ 16:9 bằng padding-bottom.
      // Tuyệt đối không chèn thêm thẻ có chiều cao px vào bên trong vì sẽ làm nhân đôi chiều cao khung đen lên ~900px!
      const isYouTube = !!this.target.closest('#movie_player, .html5-video-player, ytd-player');

      if (!isYouTube) {
        const parent = this.target.parentNode;
        const parentRect = parent ? parent.getBoundingClientRect() : null;
        const hasIntrinsicHeight = parentRect && parentRect.height >= rect.height * 0.7;
        const isOutOfFlow = comp.position === 'absolute' || comp.position === 'fixed';

        if (!isOutOfFlow && !hasIntrinsicHeight) {
          this.placeholder = document.createElement('div');
          this.placeholder.className = 'vr-placeholder';
          this.placeholder.style.width = `${rect.width}px`;
          this.placeholder.style.height = `${rect.height}px`;
          this.placeholder.style.display = comp.display === 'inline' ? 'inline-block' : comp.display;
          this.placeholder.style.margin = comp.margin;
          this.target.parentNode.insertBefore(this.placeholder, this.target);
        }
      }

      // Ambient/Cinematic Lighting của YouTube là một layer #cinematics độc lập
      // với video. Nếu player thành fixed mà layer này không ẩn, nó bị bỏ lại ở
      // kích thước cũ và trông như một nền đen/nhòe lớn phía sau video.
      if (isYouTube) {
        this.hiddenCinematics = Array.from(document.querySelectorAll('#cinematics'));
        this.hiddenCinematics.forEach((el) => el.classList.add('vr-cinematics-hidden'));
      }

      // Xác định container cuộn trước khi nâng cấp cây cha
      this.scrollContainer = this.getScrollContainer();

      // Nâng cấp stacking context cho toàn bộ cây cha (trừ body & html) để video luôn đè lên Sidebar và Top Header
      this.elevatedAncestors = [];
      let cur = this.target.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        cur.classList.add('vr-ancestor-elevated');

        // Tuyệt đối không mở overflow nếu thẻ cha là scroll container (như Twitch, Discord, SPA)
        // Việc đặt overflow: visible lên scroll container sẽ vô hiệu hóa thanh cuộn và khả năng cuộn trang
        const curComp = window.getComputedStyle(cur);
        const isScrollable = /(auto|scroll)/.test(curComp.overflowY) || /(auto|scroll)/.test(curComp.overflowX);
        if (!isScrollable) {
          cur.classList.add('vr-ancestor-unclipped');
        }

        this.elevatedAncestors.push(cur);
        cur = cur.parentElement || (cur.parentNode && cur.parentNode.host);
      }

      // 2. Tạo vùng Header ẩn (hover ra icon bàn tay) & 2 nút tối giản
      this.createDragZone();
      this.createResizeZones();

      // 3. Đặt trạng thái nổi bằng position: fixed nhưng đồng bộ cuộn trang
      this.isFloating = true;
      this.isPinned = false;
      this.target.classList.add('vr-floating');
      this.showControls();

      this.viewportTop = rect.top;
      this.viewportLeft = rect.left;
      this.pinnedViewportTop = rect.top;
      this.pinnedViewportLeft = rect.left;

      const scrollPos = this.getScrollOffsets();
      this.initialScrollY = scrollPos.y;
      this.initialScrollX = scrollPos.x;

      // Lưu lại kích thước và vị trí ban đầu trong toạ độ trang để đối chiếu
      this.initialRect = {
        pageLeft: rect.left + scrollPos.x,
        pageTop: rect.top + scrollPos.y,
        width: rect.width,
        height: rect.height
      };

      // Kích thước ban đầu: Giữ nguyên 100% kích thước pixel thực tế đang hiển thị trên màn hình
      // Tránh việc tính lại height = width / ratio làm giật/nhảy kích thước video trên các web HLS / web phim
      const initialWidth = rect.width;
      let initialHeight = rect.height;

      // Riêng với YouTube: #movie_player có thể bị padding/chừa viền đen, chuẩn hóa theo ratio nếu có
      if (isYouTube) {
        const ratio = this.getAspectRatio();
        if (ratio > 0) {
          initialHeight = Math.round(initialWidth / ratio);
        }
      }

      this.target.style.width = `${initialWidth}px`;
      this.target.style.height = `${initialHeight}px`;

      // Xác định toạ độ gốc của containing block để bù trừ chính xác (chống nhảy video do transform/filter trên feed X.com)
      this.target.style.top = '0px';
      this.target.style.left = '0px';
      const originRect = this.target.getBoundingClientRect();
      this.cbOffsetX = originRect.left;
      this.cbOffsetY = originRect.top;

      const exactLeft = rect.left - this.cbOffsetX;
      const exactTop = rect.top - this.cbOffsetY;

      this.target.style.left = `${exactLeft}px`;
      this.target.style.top = `${exactTop}px`;

      // Cập nhật trạng thái hiển thị của nút Return
      this.updateReturnButtonVisibility();

      // Ép các thẻ <video> và container con lấp đầy 100% kích thước mới (chống letterbox / nền đen)
      this.enforceInnerVideoSize();

      // Lắng nghe cuộn trang (cả window lẫn container cuộn riêng biệt)
      window.addEventListener('scroll', this.scrollHandler, { capture: true, passive: true });
      if (this.scrollContainer && this.scrollContainer !== window) {
        this.scrollContainer.addEventListener('scroll', this.scrollHandler, { passive: true });
      }

      // Cập nhật lại layout của YouTube Player để controls và progress bar tự căn chỉnh hoàn hảo
      this.refreshPlayerLayout();
    }

    /**
     * Thông báo cho YouTube Player cập nhật kích thước chuẩn, tự động tính toán
     * lại vị trí và chiều rộng của progress bar, nút play, âm lượng...
     */
    refreshPlayerLayout() {
      const w = Math.round(this.target.offsetWidth);
      const h = Math.round(this.target.offsetHeight);
      if (typeof this.target.setSize === 'function' && w > 0 && h > 0) {
        try {
          this.target.setSize(w, h);
        } catch (_) {}
      }
      window.dispatchEvent(new Event('resize'));
      this.target.dispatchEvent(new Event('resize'));
      if (this.video) this.video.dispatchEvent(new Event('resize'));
    }

    /**
     * Ép thẻ <video> và container con bên trong vừa khít 100% với this.target
     */
    enforceInnerVideoSize() {
      const isYouTube = !!this.target.closest('#movie_player, .html5-video-player, ytd-player');

      if (this.video) {
        this.video.style.setProperty('width', '100%', 'important');
        this.video.style.setProperty('height', '100%', 'important');
        this.video.style.setProperty('object-fit', 'contain', 'important');
        this.video.style.setProperty('top', '0px', 'important');
        this.video.style.setProperty('left', '0px', 'important');
        this.video.style.setProperty('transform', 'none', 'important');
      }

      if (isYouTube) {
        const containers = this.target.querySelectorAll('.html5-video-container');
        containers.forEach((c) => {
          c.style.setProperty('width', '100%', 'important');
          c.style.setProperty('height', '100%', 'important');
          c.style.setProperty('top', '0px', 'important');
          c.style.setProperty('left', '0px', 'important');
        });
      } else {
        // Mở rộng tất cả các container trung gian từ video lên đến target
        let cur = this.video?.parentElement;
        while (cur && cur !== this.target) {
          cur.style.setProperty('width', '100%', 'important');
          cur.style.setProperty('height', '100%', 'important');
          cur.style.setProperty('max-width', 'none', 'important');
          cur.style.setProperty('max-height', 'none', 'important');
          cur = cur.parentElement;
        }

        // Đảm bảo các wrapper chuyên biệt mở rộng 100%
        const wrappers = this.target.querySelectorAll(
          '.xgplayer, .xgplayer-video, .xgplayer-video-wrap, xg-video-container, ' +
          '.plyr__video-wrapper, .jw-media, .dplayer-video-wrap, .art-video-player, ' +
          '[class*="DivBasicPlayerWrapper"], [class*="DivPlayerWrapper"], ' +
          '[class*="DivVideoContainer"], [class*="DivPlayerContainer"], [class*="VideoContainer"]'
        );
        wrappers.forEach((w) => {
          w.style.setProperty('width', '100%', 'important');
          w.style.setProperty('height', '100%', 'important');
          w.style.setProperty('max-width', 'none', 'important');
          w.style.setProperty('max-height', 'none', 'important');
          if (w.classList.contains('plyr__video-wrapper')) {
            w.style.setProperty('padding-bottom', '0', 'important');
          }
        });
      }
    }

    createDragZone() {
      if (this.dragZone) return;

      this.dragZone = document.createElement('div');
      this.dragZone.className = 'vr-drag-zone';
      this.dragZone.title = 'Giữ chuột để di chuyển video';

      const actions = document.createElement('div');
      actions.className = 'vr-actions';
      ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick'].forEach((type) => {
        actions.addEventListener(type, (e) => e.stopPropagation());
      });

      // Nút 1: Picture-in-Picture (Cửa sổ nổi độc lập của trình duyệt)
      this.pipBtn = document.createElement('button');
      this.pipBtn.className = 'vr-btn-circle';
      this.pipBtn.title = 'Picture-in-Picture (Cửa sổ nổi hệ thống)';
      this.pipBtn.innerHTML = SVG_PIP;
      this.pipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.togglePictureInPicture();
      });
      this.pipBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.pipBtn.addEventListener('mousedown', (e) => e.stopPropagation());

      // Nút 2: Ghim / Bỏ ghim
      this.pinBtn = document.createElement('button');
      this.pinBtn.className = 'vr-btn-circle';
      this.pinBtn.title = 'Ghim cố định khi cuộn trang';
      this.pinBtn.innerHTML = SVG_PIN;
      this.pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!this.isFloating) this.enterFloatingMode();
        this.togglePin();
      });
      this.pinBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.pinBtn.addEventListener('mousedown', (e) => e.stopPropagation());

      // Nút 3: Trả lại (Return / Restore)
      this.returnBtn = document.createElement('button');
      this.returnBtn.className = 'vr-btn-circle vr-return-btn';
      this.returnBtn.title = 'Khôi phục về vị trí ban đầu';
      this.returnBtn.innerHTML = SVG_RETURN;
      this.returnBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.restoreOriginal();
      });
      this.returnBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.returnBtn.addEventListener('mousedown', (e) => e.stopPropagation());

      // Thứ tự các nút: Trả lại -> PiP -> Ghim
      actions.appendChild(this.returnBtn);
      actions.appendChild(this.pipBtn);
      actions.appendChild(this.pinBtn);
      this.dragZone.appendChild(actions);

      this.updateReturnButtonVisibility();

      this.target.appendChild(this.dragZone);

      // Kéo di chuyển vùng Header (icon bàn tay)
      this.dragZone.addEventListener('pointerdown', (e) => this.onMovePointerDown(e));
      this.dragZone.addEventListener('pointermove', (e) => this.onMovePointerMove(e));
      this.dragZone.addEventListener('pointerup', (e) => this.onMovePointerUp(e));
      this.dragZone.addEventListener('pointercancel', (e) => this.onMovePointerUp(e));
    }

    createResizeZones() {
      if (this.resizeZones.length) return;

      ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].forEach((edge) => {
        const zone = document.createElement('div');
        zone.className = 'vr-resize-zone';
        zone.dataset.edge = edge;
        zone.title = 'Kéo để đổi kích cỡ';
        zone.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          this.onResizePointerDown(e, edge);
        });
        zone.addEventListener('mousedown', (e) => e.stopPropagation());
        zone.addEventListener('click', (e) => e.stopPropagation());
        zone.addEventListener('pointermove', (e) => this.onResizePointerMove(e));
        zone.addEventListener('pointerup', (e) => this.onResizePointerUp(e));
        zone.addEventListener('pointercancel', (e) => this.onResizePointerUp(e));
        this.target.appendChild(zone);
        this.resizeZones.push(zone);
      });
    }

    onPageScroll() {
      if (!this.isFloating) return;

      let desiredViewportTop, desiredViewportLeft;

      if (this.isPinned) {
        desiredViewportTop = this.pinnedViewportTop;
        desiredViewportLeft = this.pinnedViewportLeft;
      } else {
        const scrollPos = this.getScrollOffsets();
        const deltaY = scrollPos.y - this.initialScrollY;
        const deltaX = scrollPos.x - this.initialScrollX;
        desiredViewportTop = this.viewportTop - deltaY;
        desiredViewportLeft = this.viewportLeft - deltaX;
      }

      const r = this.target.getBoundingClientRect();
      const shiftY = r.top - desiredViewportTop;
      const shiftX = r.left - desiredViewportLeft;

      if (Math.abs(shiftY) > 0.5) {
        this.target.style.top = `${(parseFloat(this.target.style.top) || 0) - shiftY}px`;
      }
      if (Math.abs(shiftX) > 0.5) {
        this.target.style.left = `${(parseFloat(this.target.style.left) || 0) - shiftX}px`;
      }
    }

    /**
     * Nút Return chỉ xuất hiện khi thực sự cần thiết:
     * Video đang ở chế độ nổi (isFloating) VÀ đã bị thay đổi so với trạng thái gốc
     * (đã di chuyển vị trí, hoặc đã co giãn kích thước, hoặc đang được ghim cố định).
     */
    updateReturnButtonVisibility() {
      if (!this.returnBtn) return;

      if (!this.isFloating) {
        this.returnBtn.classList.remove('vr-active');
        return;
      }

      let hasChanged = this.isPinned;

      if (!hasChanged && this.initialRect) {
        const currentWidth = this.target.offsetWidth;
        const currentHeight = this.target.offsetHeight;
        const currentLeft = parseFloat(this.target.style.left) || 0;
        const currentTop = parseFloat(this.target.style.top) || 0;

        // Vị trí trong hệ quy chiếu trang web
        const scrollPos = this.getScrollOffsets();
        const pageLeft = currentLeft + (this.cbOffsetX || 0) + (this.isPinned ? scrollPos.x : this.initialScrollX);
        const pageTop = currentTop + (this.cbOffsetY || 0) + (this.isPinned ? scrollPos.y : this.initialScrollY);

        const deltaSize = Math.abs(currentWidth - this.initialRect.width) + Math.abs(currentHeight - this.initialRect.height);
        const deltaPos = Math.abs(pageLeft - this.initialRect.pageLeft) + Math.abs(pageTop - this.initialRect.pageTop);

        // Đã di chuyển hơn 8px hoặc thay đổi kích thước hơn 8px
        if (deltaSize > 8 || deltaPos > 8) {
          hasChanged = true;
        }
      }

      if (hasChanged) {
        this.returnBtn.classList.add('vr-active');
      } else {
        this.returnBtn.classList.remove('vr-active');
      }
    }

    async togglePictureInPicture() {
      if (!this.video) return;
      try {
        if (document.pictureInPictureElement === this.video) {
          await document.exitPictureInPicture();
        } else {
          await this.video.requestPictureInPicture();
        }
      } catch (err) {
        console.warn('[VideoResize] PiP failed or not supported:', err);
      }
    }

    togglePin() {
      if (!this.isFloating) return;

      this.isPinned = !this.isPinned;

      const r = this.target.getBoundingClientRect();
      if (this.isPinned) {
        // Đã ghim: Đứng yên trên màn hình
        this.pinnedViewportTop = r.top;
        this.pinnedViewportLeft = r.left;

        this.pinBtn.classList.add('is-pinned');
        this.pinBtn.title = 'Bỏ ghim (video sẽ cuộn theo trang)';
      } else {
        // Bỏ ghim: Cập nhật lại mốc cuộn theo vị trí hiện tại
        this.viewportTop = r.top;
        this.viewportLeft = r.left;
        const scrollPos = this.getScrollOffsets();
        this.initialScrollY = scrollPos.y;
        this.initialScrollX = scrollPos.x;

        this.pinBtn.classList.remove('is-pinned');
        this.pinBtn.title = 'Ghim cố định khi cuộn trang';
      }

      this.updateReturnButtonVisibility();
    }

    restoreOriginal() {
      if (!this.isFloating) return;

      window.removeEventListener('scroll', this.scrollHandler, { capture: true });
      if (this.scrollContainer && this.scrollContainer !== window) {
        this.scrollContainer.removeEventListener('scroll', this.scrollHandler);
      }
      this.scrollContainer = null;

      if (this.placeholder && this.placeholder.parentNode) {
        this.placeholder.remove();
      }
      this.placeholder = null;

      // Trả lại stacking context ban đầu cho các thẻ cha
      if (this.elevatedAncestors && this.elevatedAncestors.length > 0) {
        this.elevatedAncestors.forEach((el) => {
          el.classList.remove('vr-ancestor-elevated', 'vr-ancestor-unclipped');
        });
        this.elevatedAncestors = [];
      }

      // Trả lại Ambient mode đúng như trạng thái YouTube trước khi float.
      this.hiddenCinematics.forEach((el) => el.classList.remove('vr-cinematics-hidden'));
      this.hiddenCinematics = [];


      this.target.classList.remove('vr-floating', 'vr-controls-visible');
      this.target.style.cssText = this.originalStyleText;

      if (this.originalInnerStyles) {
        if (this.originalInnerStyles.video?.element.isConnected) {
          this.originalInnerStyles.video.element.style.cssText = this.originalInnerStyles.video.cssText;
        }
        this.originalInnerStyles.containers.forEach(({ element, cssText }) => {
          if (element.isConnected) element.style.cssText = cssText;
        });
        if (this.originalInnerStyles.controls?.element.isConnected) {
          this.originalInnerStyles.controls.element.style.cssText = this.originalInnerStyles.controls.cssText;
        }
      }

      if (this.isWrapped && this.video) {
        this.video.style.setProperty('width', '100%', 'important');
        this.video.style.setProperty('height', 'auto', 'important');
        this.video.style.setProperty('margin', '0', 'important');
        this.video.style.setProperty('max-width', '100%', 'important');
        this.video.style.setProperty('display', 'block', 'important');
      }

      this.isFloating = false;
      this.isPinned = false;
      this.pinnedViewportTop = 0;
      this.pinnedViewportLeft = 0;
      this.cbOffsetX = 0;
      this.cbOffsetY = 0;
      this.initialRect = null;
      this.pinBtn.classList.remove('is-pinned');
      this.updateReturnButtonVisibility();

      // YouTube cần thêm một nhịp layout sau khi player fixed quay về luồng trang.
      const refreshPlayerLayout = () => {
        void this.target.offsetWidth;
        window.dispatchEvent(new Event('resize'));
        this.target.dispatchEvent(new Event('resize'));
        if (this.video) this.video.dispatchEvent(new Event('resize'));
        if (typeof this.target.setSize === 'function') {
          const rect = this.target.getBoundingClientRect();
          this.target.setSize(Math.round(rect.width), Math.round(rect.height));
        }
      };
      refreshPlayerLayout();
      requestAnimationFrame(() => requestAnimationFrame(refreshPlayerLayout));
      setTimeout(refreshPlayerLayout, 100);
      setTimeout(refreshPlayerLayout, 250);
    }

    /**
     * Kéo góc Resize
     */
    onResizePointerDown(e, edge = 'se') {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      // Một cú click chỉ "arm" resize; chỉ float sau khi người dùng kéo đủ xa.
      this.resizeGesture = {
        edge,
        startX: e.clientX,
        startY: e.clientY,
        pointerId: e.pointerId
      };

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (_) {}
    }

    startResize(e, edge, startX = e.clientX, startY = e.clientY) {
      if (!this.isFloating) this.enterFloatingMode();

      this.isResizing = true;
      this.handle.classList.add('vr-resizing');
      this.resizeEdge = edge;

      this.resizeStartX = startX;
      this.resizeStartY = startY;
      this.resizeStartScreenX = e.screenX;
      this.resizeStartScreenY = e.screenY;
      this.resizeStartWidth = this.target.offsetWidth;
      this.resizeStartHeight = this.target.offsetHeight;
      this.resizeStartLeft = parseFloat(this.target.style.left) || 0;
      this.resizeStartTop = parseFloat(this.target.style.top) || 0;

      // Ưu tiên tỷ lệ thực tế của khung target hiện tại để resize bắt đầu mượt mà 1:1 không bị nhảy giật
      if (this.resizeStartWidth > 0 && this.resizeStartHeight > 0) {
        this.aspectRatio = this.resizeStartWidth / this.resizeStartHeight;
      } else {
        this.aspectRatio = this.getAspectRatio();
      }
    }

    onResizePointerMove(e) {
      if (!this.isResizing) {
        if (!this.resizeGesture) return;
        const distance = Math.hypot(
          e.clientX - this.resizeGesture.startX,
          e.clientY - this.resizeGesture.startY
        );
        // Ngưỡng 7px để chống nhận nhầm khi chỉ click chuột
        if (distance < 7) return;

        const gesture = this.resizeGesture;
        this.resizeGesture = null;
        // Bắt đầu resize với mốc chuột hiện tại để loại bỏ bước nhảy giật 7px ban đầu
        this.startResize(e, gesture.edge, e.clientX, e.clientY);
      }

      const deltaX = e.clientX - this.resizeStartX;
      const deltaY = e.clientY - this.resizeStartY;
      const maxWidth = window.innerWidth * 0.96;
      const edge = this.resizeEdge;

      // Xác định độ dịch chuyển delta chuẩn xác cho từng hướng kéo
      let delta = 0;
      const isDiagonal = (edge.includes('e') || edge.includes('w')) && (edge.includes('n') || edge.includes('s'));

      if (isDiagonal) {
        const hVal = edge.includes('e') ? deltaX : -deltaX;
        const vVal = (edge.includes('s') ? deltaY : -deltaY) * this.aspectRatio;
        // Lấy trục có biên độ dịch chuyển lớn hơn để video bám sát chuyển động tay chuột
        delta = Math.abs(hVal) >= Math.abs(vVal) ? hVal : vVal;
      } else if (edge.includes('e')) {
        delta = deltaX;
      } else if (edge.includes('w')) {
        delta = -deltaX;
      } else if (edge.includes('s')) {
        delta = deltaY * this.aspectRatio;
      } else if (edge.includes('n')) {
        delta = -deltaY * this.aspectRatio;
      }

      const newWidth = Math.min(maxWidth, Math.max(220, this.resizeStartWidth + delta));
      // Tính chiều cao mới dựa trực tiếp trên tỉ lệ co giãn từ kích thước ban đầu:
      // Giữ nguyên độ cao thực tế của player (bao gồm cả thanh điều khiển), không bị giật thụt hẫng
      const scale = newWidth / this.resizeStartWidth;
      const newHeight = Math.max(120, Math.round(this.resizeStartHeight * scale));

      this.target.style.width = `${newWidth}px`;
      this.target.style.height = `${newHeight}px`;
      if (edge.includes('w')) this.target.style.left = `${this.resizeStartLeft + this.resizeStartWidth - newWidth}px`;
      if (edge.includes('n')) this.target.style.top = `${this.resizeStartTop + this.resizeStartHeight - newHeight}px`;

      const r = this.target.getBoundingClientRect();
      if (!this.isPinned) {
        this.viewportLeft = r.left;
        this.viewportTop = r.top;
        const scrollPos = this.getScrollOffsets();
        this.initialScrollX = scrollPos.x;
        this.initialScrollY = scrollPos.y;
      } else {
        this.pinnedViewportLeft = r.left;
        this.pinnedViewportTop = r.top;
      }

      this.enforceInnerVideoSize();

      this.refreshPlayerLayout();
      this.updateReturnButtonVisibility();
    }

    onResizePointerUp(e) {
      const wasResizing = this.isResizing;
      this.resizeGesture = null;
      if (!wasResizing) {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}
        return;
      }
      this.isResizing = false;
      this.handle.classList.remove('vr-resizing');

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}

      this.refreshPlayerLayout();
      this.updateReturnButtonVisibility();
      this.resetHideTimer();
    }

    /**
     * Kéo di chuyển vùng Header (icon bàn tay)
     * Chỉ chuyển sang float khi người dùng thực sự kéo chuột, không chuyển khi chỉ nhấn/click
     */
    onMovePointerDown(e) {
      if (e.button !== 0 || e.target.closest('.vr-actions')) return;

      // Lưu cử chỉ bắt đầu
      this.moveGesture = {
        startX: e.clientX,
        startY: e.clientY,
        pointerId: e.pointerId
      };

      try {
        this.dragZone.setPointerCapture(e.pointerId);
      } catch (_) {}
    }

    startMove(e, startX = e.clientX, startY = e.clientY) {
      if (!this.isFloating) this.enterFloatingMode();

      this.isMoving = true;
      this.dragZone.classList.add('vr-dragging');

      this.moveStartX = startX;
      this.moveStartY = startY;
      this.moveStartScreenX = e.screenX;
      this.moveStartScreenY = e.screenY;
      this.moveStartLeft = parseFloat(this.target.style.left) || 0;
      this.moveStartTop = parseFloat(this.target.style.top) || 0;
    }

    onMovePointerMove(e) {
      if (!this.isMoving) {
        if (!this.moveGesture) return;
        const distance = Math.hypot(
          e.clientX - this.moveGesture.startX,
          e.clientY - this.moveGesture.startY
        );
        // Chỉ kích hoạt float và di chuyển khi chuột đã rê qua ngưỡng 6px
        if (distance < 6) return;

        const gesture = this.moveGesture;
        this.moveGesture = null;
        this.startMove(e, gesture.startX, gesture.startY);
      }

      const deltaX = e.clientX - this.moveStartX;
      const deltaY = e.clientY - this.moveStartY;

      const currentLeft = this.moveStartLeft + deltaX;
      const currentTop = this.moveStartTop + deltaY;

      this.target.style.left = `${currentLeft}px`;
      this.target.style.top = `${currentTop}px`;

      // Cập nhật lại mốc viewport
      const r = this.target.getBoundingClientRect();
      if (!this.isPinned) {
        this.viewportTop = r.top;
        this.viewportLeft = r.left;
        const scrollPos = this.getScrollOffsets();
        this.initialScrollY = scrollPos.y;
        this.initialScrollX = scrollPos.x;
      } else {
        this.pinnedViewportTop = r.top;
        this.pinnedViewportLeft = r.left;
      }

      this.updateReturnButtonVisibility();
    }

    onMovePointerUp(e) {
      const gesture = this.moveGesture;
      this.moveGesture = null;

      if (!this.isMoving) {
        try {
          if (this.dragZone.hasPointerCapture(e.pointerId)) {
            this.dragZone.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}

        // Nếu người dùng chỉ click vào thanh header mà không kéo di chuyển,
        // cho phép click xuyên qua để phát/tạm dừng video (nhưng không kích hoạt link mở to video)
        if (gesture && !e.target.closest('.vr-actions')) {
          this.dragZone.style.pointerEvents = 'none';
          const underlyingEl = document.elementFromPoint(e.clientX, e.clientY);
          this.dragZone.style.pointerEvents = '';
          const isLink = underlyingEl && underlyingEl.closest('a[href], [role="link"]');
          if (!isLink && underlyingEl && underlyingEl !== this.dragZone && !this.dragZone.contains(underlyingEl)) {
            underlyingEl.dispatchEvent(new MouseEvent('click', {
              bubbles: true,
              cancelable: true,
              view: window,
              clientX: e.clientX,
              clientY: e.clientY
            }));
          }
        }
        return;
      }

      this.isMoving = false;
      this.dragZone.classList.remove('vr-dragging');

      try {
        if (this.dragZone.hasPointerCapture(e.pointerId)) {
          this.dragZone.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}

      this.updateReturnButtonVisibility();
    }

    destroy() {
      if (this.isFloating) {
        this.restoreOriginal();
      }

      if (this.videoStyleObserver) {
        this.videoStyleObserver.disconnect();
        this.videoStyleObserver = null;
      }

      if (this.hoverHandler) {
        window.removeEventListener('mousemove', this.hoverHandler);
        this.hoverHandler = null;
      }

      clearTimeout(this.hideTimer);

      if (this.handle) {
        this.handle.remove();
        this.handle = null;
      }

      if (this.dragZone) {
        this.dragZone.remove();
        this.dragZone = null;
      }

      if (this.resizeZones) {
        this.resizeZones.forEach((z) => z.remove());
        this.resizeZones = [];
      }

      if (this.isWrapped && this.video && this.video.parentNode === this.target) {
        const wrapper = this.target;
        wrapper.parentNode.insertBefore(this.video, wrapper);
        this.video.style.cssText = this.originalVideoCssText || '';
        wrapper.remove();
        this.target = this.video;
        this.isWrapped = false;
      }

      if (this.scrollContainer && this.scrollContainer !== window) {
        this.scrollContainer.removeEventListener('scroll', this.scrollHandler);
      }
      this.scrollContainer = null;
      window.removeEventListener('scroll', this.scrollHandler, { capture: true, passive: true });
    }
  }

  /**
   * Quét và khởi tạo cho video
   */
  function scanAndAttachVideos(root = document) {
    const videoElements = [];

    if (root.querySelectorAll) {
      videoElements.push(...root.querySelectorAll('video'));
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node) {
      if (node.shadowRoot) {
        videoElements.push(...scanAndAttachVideos(node.shadowRoot));
      }
      node = walker.nextNode();
    }

    videoElements.forEach((video) => {
      if (!videoInstances.has(video)) {
        const controller = new VideoResizeController(video);
        videoInstances.set(video, controller);
      }
    });

    return videoElements;
  }

  let scanTimeout = null;
  const debouncedScan = () => {
    if (scanTimeout) return;
    scanTimeout = setTimeout(() => {
      scanTimeout = null;
      scanAndAttachVideos();
    }, 200);
  };

  const observer = new MutationObserver((mutations) => {
    if (!isExtensionActive) return;
    let shouldScan = false;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const className = typeof node.className === 'string' ? node.className : '';
          if (className.includes('vr-') || node.closest?.('[class*="vr-"]')) {
            continue;
          }
          if (node.tagName === 'VIDEO' || (node.querySelector && node.querySelector('video'))) {
            shouldScan = true;
            break;
          }
        }
      }
      if (shouldScan) break;
    }
    if (shouldScan) debouncedScan();
  });

  let isExtensionActive = false;
  let periodicScanTimer = null;

  function startExtension() {
    if (isExtensionActive) return;
    isExtensionActive = true;

    try {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}

    if (!periodicScanTimer) {
      periodicScanTimer = setInterval(() => {
        if (isExtensionActive) debouncedScan();
      }, 1500);
    }

    debouncedScan();
  }

  function stopExtension() {
    if (!isExtensionActive) return;
    isExtensionActive = false;

    try {
      observer.disconnect();
    } catch (e) {}

    if (periodicScanTimer) {
      clearInterval(periodicScanTimer);
      periodicScanTimer = null;
    }

    activeControllers.forEach((ctrl) => {
      try {
        ctrl.destroy();
      } catch (e) {}
    });
    activeControllers.clear();
  }

  function evaluateState(settings) {
    const globalEnabled = settings && settings.globalEnabled !== undefined ? settings.globalEnabled : true;
    const excludedDomains = settings && Array.isArray(settings.excludedDomains) ? settings.excludedDomains : DEFAULT_SETTINGS.excludedDomains;

    const isExcluded = isDomainExcluded(window.location.hostname, excludedDomains);
    const shouldBeActive = globalEnabled && !isExcluded;

    if (shouldBeActive) {
      startExtension();
    } else {
      stopExtension();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (isExtensionActive) scanAndAttachVideos();
    });
  }

  document.addEventListener('play', (e) => {
    if (isExtensionActive && e.target && e.target.tagName === 'VIDEO' && !videoInstances.has(e.target)) {
      debouncedScan();
    }
  }, true);

  document.addEventListener('canplay', (e) => {
    if (isExtensionActive && e.target && e.target.tagName === 'VIDEO' && !videoInstances.has(e.target)) {
      debouncedScan();
    }
  }, true);

  const handleSPANavigation = () => {
    if (!isExtensionActive) return;
    activeControllers.forEach((ctrl) => {
      if (ctrl.isFloating) ctrl.restoreOriginal();
    });
    setTimeout(() => {
      if (isExtensionActive) scanAndAttachVideos();
    }, 500);
  };

  window.addEventListener('popstate', handleSPANavigation);
  document.addEventListener('yt-navigate-finish', handleSPANavigation);
  document.addEventListener('yt-page-data-updated', handleSPANavigation);

  document.addEventListener('fullscreenchange', () => {
    const isFS = !!document.fullscreenElement;
    activeControllers.forEach((ctrl) => {
      if (isFS) ctrl.hideHandle();
    });
  });

  // Khởi tạo trạng thái ban đầu từ Storage
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
      evaluateState(settings);
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') {
        chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
          evaluateState(settings);
        });
      }
    });
  } else {
    const isExcluded = isDomainExcluded(window.location.hostname, DEFAULT_SETTINGS.excludedDomains);
    if (!isExcluded) startExtension();
  }

  // Lắng nghe thông điệp từ background service worker khi click icon
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request) => {
      if (request && request.action === 'VR_SHOW_CAPSULE') {
        showCapsuleToast(request);
      }
    });
  }
})();
