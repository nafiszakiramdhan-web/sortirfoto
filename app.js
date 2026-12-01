(() => {
  'use strict';

  // =========================================================================
  // Konstanta & State Aplikasi
  // =========================================================================
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
  const STORAGE_KEY_API_URL = 'sortirfoto_api_url';
  const DEFAULT_THRESHOLD = 0.52;

  const state = {
    aiReady: false,
    apiUrl: '',
    apiSource: 'none', // 'query' | 'localStorage' | 'config' | 'none'
    folderId: '',
    referenceDescriptor: null,
    referenceObjectUrl: null,
    threshold: DEFAULT_THRESHOLD,
    isScanning: false,
    abortRequested: false,
    cameraStream: null,
    facingMode: 'user',
  };

  // =========================================================================
  // Elemen DOM
  // =========================================================================
  const el = {
    // Status header
    aiStatusDot: document.getElementById('ai-status-dot'),
    aiStatusText: document.getElementById('ai-status-text'),
    apiStatusBadge: document.getElementById('api-status-badge'),
    apiStatusDot: document.getElementById('api-status-dot'),
    apiStatusText: document.getElementById('api-status-text'),
    apiStatusTextShort: document.getElementById('api-status-text-short'),
    openSettingsBtn: document.getElementById('open-settings-btn'),

    // Alert
    appAlert: document.getElementById('app-alert'),

    // Drive input
    driveUrlInput: document.getElementById('drive-url-input'),
    clearDriveBtn: document.getElementById('clear-drive-btn'),
    folderIdFeedback: document.getElementById('folder-id-feedback'),

    // Selfie input
    selfieFileInput: document.getElementById('selfie-file-input'),
    selfieDropzone: document.getElementById('selfie-dropzone'),
    uploadTriggerBtn: document.getElementById('upload-trigger-btn'),
    openCameraBtn: document.getElementById('open-camera-btn'),
    selfiePreviewContainer: document.getElementById('selfie-preview-container'),
    selfiePreviewImg: document.getElementById('selfie-preview-img'),
    selfieFaceStatus: document.getElementById('selfie-face-status'),
    removeSelfieBtn: document.getElementById('remove-selfie-btn'),

    // Threshold & Scan
    thresholdSlider: document.getElementById('threshold-slider'),
    thresholdValue: document.getElementById('threshold-value'),
    startScanBtn: document.getElementById('start-scan-btn'),
    startScanLabel: document.getElementById('start-scan-label'),
    stopScanBtn: document.getElementById('stop-scan-btn'),

    // Results & Progress
    resultsSection: document.getElementById('results-section'),
    progressText: document.getElementById('progress-text'),
    progressPercent: document.getElementById('progress-percent'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    statTotal: document.getElementById('stat-total'),
    statScanned: document.getElementById('stat-scanned'),
    statMatched: document.getElementById('stat-matched'),
    statFailed: document.getElementById('stat-failed'),
    galleryCount: document.getElementById('gallery-count'),
    galleryEmpty: document.getElementById('gallery-empty'),
    galleryEmptyText: document.getElementById('gallery-empty-text'),
    galleryGrid: document.getElementById('gallery-grid'),

    // Settings Modal
    settingsDialog: document.getElementById('settings-dialog'),
    settingsForm: document.getElementById('settings-form'),
    settingsSourceInfo: document.getElementById('settings-source-info'),
    apiUrlInput: document.getElementById('api-url-input'),
    settingsError: document.getElementById('settings-error'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    cancelSettingsBtn: document.getElementById('cancel-settings-btn'),
    clearApiBtn: document.getElementById('clear-api-btn'),

    // Camera Modal
    cameraDialog: document.getElementById('camera-dialog'),
    cameraVideo: document.getElementById('camera-video'),
    cameraCanvas: document.getElementById('camera-canvas'),
    cameraError: document.getElementById('camera-error'),
    closeCameraBtn: document.getElementById('close-camera-btn'),
    switchCameraBtn: document.getElementById('switch-camera-btn'),
    capturePhotoBtn: document.getElementById('capture-photo-btn'),

    // Lightbox Modal
    lightboxDialog: document.getElementById('lightbox-dialog'),
    lightboxTitle: document.getElementById('lightbox-title'),
    lightboxMeta: document.getElementById('lightbox-meta'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxDownloadBtn: document.getElementById('lightbox-download-btn'),
    closeLightboxBtn: document.getElementById('close-lightbox-btn'),
  };

  // =========================================================================
  // Utilitas UI & Alert
  // =========================================================================
  function showAlert(message, type = 'info') {
    const styles = {
      info: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
      success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
      warning: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
      error: 'border-rose-500/30 bg-rose-500/10 text-rose-200',
    };
    el.appAlert.className = `mb-6 rounded-xl border px-4 py-3 text-sm ${styles[type] || styles.info}`;
    el.appAlert.textContent = message;
    el.appAlert.classList.remove('hidden');
  }

  function hideAlert() {
    el.appAlert.classList.add('hidden');
    el.appAlert.textContent = '';
  }

  function updateScanButtonState() {
    const ready =
      state.aiReady &&
      Boolean(state.apiUrl) &&
      Boolean(state.folderId) &&
      Boolean(state.referenceDescriptor) &&
      !state.isScanning;

    el.startScanBtn.disabled = !ready;
  }

  function isValidHttpUrl(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }

  // =========================================================================
  // Manajemen Konfigurasi URL API yang Aman (Client-Side)
  // Urutan prioritas:
  // 1. Parameter URL ?api=... (simpan ke localStorage + bersihkan URL)
  // 2. localStorage ('sortirfoto_api_url')
  // 3. CONFIG.APPS_SCRIPT_URL (dari config.local.js lokal jika ada)
  // =========================================================================
  function getLocalConfigUrl() {
    if (typeof CONFIG !== 'undefined' && CONFIG && typeof CONFIG.APPS_SCRIPT_URL === 'string') {
      return CONFIG.APPS_SCRIPT_URL.trim();
    }
    return '';
  }

  function resolveApiUrl() {
    const params = new URLSearchParams(window.location.search);
    const queryApi = (params.get('api') || '').trim();

    if (queryApi && isValidHttpUrl(queryApi)) {
      try {
        localStorage.setItem(STORAGE_KEY_API_URL, queryApi);
      } catch {
        // Abaikan jika storage diblokir browser
      }

      // Bersihkan parameter ?api dari address bar agar link tetap bersih
      params.delete('api');
      const remainingQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);

      state.apiUrl = queryApi;
      state.apiSource = 'query';
      updateApiStatusUI();
      showAlert('URL server API berhasil diterapkan dan disimpan secara aman di browser Anda.', 'success');
      return;
    }

    let savedUrl = '';
    try {
      savedUrl = (localStorage.getItem(STORAGE_KEY_API_URL) || '').trim();
    } catch {
      savedUrl = '';
    }

    if (savedUrl && isValidHttpUrl(savedUrl)) {
      state.apiUrl = savedUrl;
      state.apiSource = 'localStorage';
      updateApiStatusUI();
      return;
    }

    const localConfigUrl = getLocalConfigUrl();
    if (localConfigUrl && isValidHttpUrl(localConfigUrl)) {
      state.apiUrl = localConfigUrl;
      state.apiSource = 'config';
      updateApiStatusUI();
      return;
    }

    state.apiUrl = '';
    state.apiSource = 'none';
    updateApiStatusUI();
  }

  function updateApiStatusUI() {
    const sourceLabels = {
      query: 'Parameter URL (disimpan ke browser)',
      localStorage: 'Penyimpanan Browser (localStorage)',
      config: 'Konfigurasi Lokal (config.local.js)',
      none: 'Belum diatur',
    };

    if (state.apiUrl) {
      el.apiStatusDot.className = 'h-2 w-2 rounded-full bg-emerald-400';
      el.apiStatusText.textContent = 'API Terhubung';
      el.apiStatusTextShort.textContent = 'API OK';
      el.settingsSourceInfo.innerHTML = `Sumber konfigurasi aktif: <strong class="text-emerald-300">${sourceLabels[state.apiSource]}</strong>`;
    } else {
      el.apiStatusDot.className = 'h-2 w-2 rounded-full bg-rose-400';
      el.apiStatusText.textContent = 'API Belum Diatur';
      el.apiStatusTextShort.textContent = 'Set API';
      el.settingsSourceInfo.innerHTML = 'Sumber konfigurasi aktif: <strong class="text-rose-300">Belum diatur</strong>';
    }

    updateScanButtonState();
  }

  function openSettingsModal() {
    el.apiUrlInput.value = state.apiUrl || '';
    el.settingsError.classList.add('hidden');
    el.settingsError.textContent = '';
    el.settingsDialog.showModal();
    el.apiUrlInput.focus();
  }

  function handleSaveApiUrl(event) {
    event.preventDefault();
    const rawUrl = el.apiUrlInput.value.trim();

    if (!rawUrl) {
      el.settingsError.textContent = 'Masukkan URL Web App Apps Script terlebih dahulu.';
      el.settingsError.classList.remove('hidden');
      return;
    }

    if (!isValidHttpUrl(rawUrl)) {
      el.settingsError.textContent = 'Format URL tidak valid. Pastikan diawali dengan https://';
      el.settingsError.classList.remove('hidden');
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY_API_URL, rawUrl);
    } catch {
      el.settingsError.textContent = 'Gagal menyimpan ke localStorage browser.';
      el.settingsError.classList.remove('hidden');
      return;
    }

    state.apiUrl = rawUrl;
    state.apiSource = 'localStorage';
    updateApiStatusUI();
    el.settingsDialog.close();
    showAlert('URL Server API berhasil disimpan ke browser.', 'success');
  }

  function handleClearApiUrl() {
    try {
      localStorage.removeItem(STORAGE_KEY_API_URL);
    } catch {
      // Abaikan
    }

    const fallbackLocal = getLocalConfigUrl();
    if (fallbackLocal && isValidHttpUrl(fallbackLocal)) {
      state.apiUrl = fallbackLocal;
      state.apiSource = 'config';
    } else {
      state.apiUrl = '';
      state.apiSource = 'none';
    }

    el.apiUrlInput.value = state.apiUrl;
    updateApiStatusUI();
    showAlert('URL Server API telah dihapus dari penyimpanan browser.', 'info');
  }

  // =========================================================================
  // Pemuatan Model AI (@vladmandic/face-api)
  // =========================================================================
  async function loadFaceApiModels() {
    el.aiStatusDot.className = 'h-2 w-2 rounded-full bg-amber-400 animate-pulse';
    el.aiStatusText.textContent = 'Memuat AI...';

    try {
      if (typeof faceapi === 'undefined') {
        throw new Error('Library face-api gagal dimuat dari CDN.');
      }

      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);

      state.aiReady = true;
      el.aiStatusDot.className = 'h-2 w-2 rounded-full bg-emerald-400';
      el.aiStatusText.textContent = 'AI Siap';
      updateScanButtonState();

      // Jika pengguna sudah upload selfie sebelum model selesai dimuat, langsung proses
      if (el.selfiePreviewImg.src && !el.selfiePreviewContainer.classList.contains('hidden') && !state.referenceDescriptor) {
        await extractReferenceDescriptor();
      }
    } catch (err) {
      console.error('Gagal memuat model AI:', err);
      state.aiReady = false;
      el.aiStatusDot.className = 'h-2 w-2 rounded-full bg-rose-500';
      el.aiStatusText.textContent = 'AI Gagal';
      showAlert('Gagal memuat model AI pengenalan wajah. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    }
  }

  // =========================================================================
  // Ekstraksi Folder ID Google Drive
  // =========================================================================
  function extractDriveFolderId(input) {
    const trimmed = (input || '').trim();
    if (!trimmed) return '';

    const patterns = [
      /drive\.google\.com\/drive\/(?:u\/\d+\/|mobile\/)?folders\/([a-zA-Z0-9_-]{10,})/,
      /drive\.google\.com\/(?:open|folderview)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/,
      /[?&]id=([a-zA-Z0-9_-]{10,})/,
      /^([a-zA-Z0-9_-]{15,})$/,
    ];

    for (const regex of patterns) {
      const match = trimmed.match(regex);
      if (match && match[1]) {
        return match[1];
      }
    }

    return '';
  }

  function handleDriveInputChange() {
    const rawValue = el.driveUrlInput.value;
    el.clearDriveBtn.classList.toggle('hidden', !rawValue.trim());

    const folderId = extractDriveFolderId(rawValue);
    state.folderId = folderId;

    if (!rawValue.trim()) {
      el.folderIdFeedback.className = 'mt-2.5 flex items-center gap-2 text-xs text-slate-400';
      el.folderIdFeedback.innerHTML = '<span>Pastikan folder diatur ke <strong class="text-slate-300">Siapa saja yang memiliki link</strong>.</span>';
    } else if (folderId) {
      el.folderIdFeedback.className = 'mt-2.5 flex items-center gap-2 text-xs text-emerald-400';
      el.folderIdFeedback.innerHTML = `<span>✓ Folder ID terdeteksi:</span> <code class="rounded bg-surface-950 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300 ring-1 ring-emerald-500/25">${escapeHtml(folderId)}</code>`;
    } else {
      el.folderIdFeedback.className = 'mt-2.5 flex items-center gap-2 text-xs text-amber-400';
      el.folderIdFeedback.textContent = 'Format link folder Google Drive belum dikenali. Periksa kembali tautan Anda.';
    }

    updateScanButtonState();
  }

  // =========================================================================
  // Input Wajah Patokan (Upload Galeri & Kamera)
  // =========================================================================
  function setSelfieStatus(message, tone = 'neutral') {
    const tones = {
      neutral: 'border-slate-700/70 bg-surface-950 text-slate-300',
      success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      error: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    };
    el.selfieFaceStatus.className = `w-full rounded-xl border px-3 py-2 text-xs ${tones[tone] || tones.neutral}`;
    el.selfieFaceStatus.textContent = message;
  }

  function resetReferenceSelfie() {
    if (state.referenceObjectUrl) {
      URL.revokeObjectURL(state.referenceObjectUrl);
      state.referenceObjectUrl = null;
    }
    state.referenceDescriptor = null;
    el.selfiePreviewImg.removeAttribute('src');
    el.selfieFileInput.value = '';
    el.selfiePreviewContainer.classList.add('hidden');
    el.selfiePreviewContainer.classList.remove('flex');
    el.selfieDropzone.classList.remove('hidden');
    el.removeSelfieBtn.classList.add('hidden');
    updateScanButtonState();
  }

  async function loadReferenceImageFromBlob(blob) {
    if (!blob || !blob.type.startsWith('image/')) {
      showAlert('File yang dipilih harus berupa gambar (JPG, PNG, WebP).', 'warning');
      return;
    }

    if (state.referenceObjectUrl) {
      URL.revokeObjectURL(state.referenceObjectUrl);
    }

    state.referenceDescriptor = null;
    state.referenceObjectUrl = URL.createObjectURL(blob);

    el.selfieDropzone.classList.add('hidden');
    el.selfiePreviewContainer.classList.remove('hidden');
    el.selfiePreviewContainer.classList.add('flex');
    el.removeSelfieBtn.classList.remove('hidden');
    setSelfieStatus('Memuat foto & mendeteksi wajah...', 'neutral');
    updateScanButtonState();

    await new Promise((resolve, reject) => {
      el.selfiePreviewImg.onload = resolve;
      el.selfiePreviewImg.onerror = reject;
      el.selfiePreviewImg.src = state.referenceObjectUrl;
    });

    if (!state.aiReady) {
      setSelfieStatus('Foto siap. Menunggu model AI selesai dimuat...', 'neutral');
      return;
    }

    await extractReferenceDescriptor();
  }

  async function extractReferenceDescriptor() {
    try {
      setSelfieStatus('Menganalisis fitur wajah patokan...', 'neutral');

      const detections = await faceapi
        .detectAllFaces(el.selfiePreviewImg)
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (!detections || detections.length === 0) {
        state.referenceDescriptor = null;
        setSelfieStatus('Wajah tidak terdeteksi. Gunakan foto selfie yang lebih terang dan menghadap kamera.', 'error');
        updateScanButtonState();
        return;
      }

      // Ambil wajah dengan area terbesar jika ada lebih dari satu wajah
      detections.sort((a, b) => {
        const areaA = a.detection.box.width * a.detection.box.height;
        const areaB = b.detection.box.width * b.detection.box.height;
        return areaB - areaA;
      });

      state.referenceDescriptor = detections[0].descriptor;

      if (detections.length > 1) {
        setSelfieStatus(`Terdeteksi ${detections.length} wajah — wajah terbesar dipilih sebagai patokan.`, 'warning');
      } else {
        setSelfieStatus('✓ Wajah patokan berhasil dikenali dan siap digunakan.', 'success');
      }

      updateScanButtonState();
    } catch (err) {
      console.error('Error ekstraksi wajah patokan:', err);
      state.referenceDescriptor = null;
      setSelfieStatus('Terjadi kesalahan saat menganalisis wajah patokan.', 'error');
      updateScanButtonState();
    }
  }

  // Kamera Selfie
  async function startCamera() {
    stopCameraStream();
    el.cameraError.classList.add('hidden');
    el.cameraError.textContent = '';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.cameraError.textContent = 'Browser ini tidak mendukung akses kamera atau halaman tidak dibuka melalui HTTPS.';
      el.cameraError.classList.remove('hidden');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: state.facingMode,
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      state.cameraStream = stream;
      el.cameraVideo.srcObject = stream;
    } catch (err) {
      console.error('Gagal membuka kamera:', err);
      el.cameraError.textContent = 'Tidak dapat mengakses kamera. Pastikan izin kamera telah diberikan.';
      el.cameraError.classList.remove('hidden');
    }
  }

  function stopCameraStream() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }
    el.cameraVideo.srcObject = null;
  }

  async function openCameraModal() {
    el.cameraDialog.showModal();
    await startCamera();
  }

  function closeCameraModal() {
    stopCameraStream();
    if (el.cameraDialog.open) {
      el.cameraDialog.close();
    }
  }

  async function captureCameraPhoto() {
    if (!state.cameraStream || !el.cameraVideo.videoWidth) {
      el.cameraError.textContent = 'Kamera belum siap. Tunggu sebentar lalu coba lagi.';
      el.cameraError.classList.remove('hidden');
      return;
    }

    const canvas = el.cameraCanvas;
    canvas.width = el.cameraVideo.videoWidth;
    canvas.height = el.cameraVideo.videoHeight;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(el.cameraVideo, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    closeCameraModal();

    if (blob) {
      await loadReferenceImageFromBlob(blob);
    }
  }

  // =========================================================================
  // Fetch Daftar Foto dari Apps Script & Pemindaian Wajah
  // =========================================================================
  function normalizePhotoList(payload) {
    if (!payload) return [];
    if (payload.error) {
      throw new Error(typeof payload.error === 'string' ? payload.error : 'Server mengembalikan pesan error.');
    }

    const rawList = Array.isArray(payload)
      ? payload
      : payload.files || payload.photos || payload.data || payload.items || [];

    if (!Array.isArray(rawList)) {
      throw new Error('Format respons JSON dari server tidak dikenali.');
    }

    return rawList
      .map((item, idx) => {
        const thumbUrl = item.thumbUrl || item.thumbnailLink || item.thumb || item.url || '';
        const downloadUrl = item.downloadUrl || item.webContentLink || item.originalUrl || thumbUrl;
        const name = item.name || item.title || `Foto-${idx + 1}.jpg`;
        const id = item.id || `${idx}`;
        return { id, name, thumbUrl, downloadUrl };
      })
      .filter((item) => Boolean(item.thumbUrl));
  }

  function loadCorsImage(url, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      const timer = setTimeout(() => {
        img.src = '';
        reject(new Error('Timeout memuat gambar'));
      }, timeoutMs);

      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };

      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Gagal memuat gambar (CORS atau URL tidak valid)'));
      };

      img.src = url;
    });
  }

  function distanceToSimilarityPercent(distance) {
    const score = Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
    return score;
  }

  function appendMatchedCard(photo, distance) {
    el.galleryEmpty.classList.add('hidden');

    const similarity = distanceToSimilarityPercent(distance);
    const card = document.createElement('article');
    card.className =
      'card-enter group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-surface-900 shadow-lg shadow-black/25 transition hover:border-sky-500/50';

    card.innerHTML = `
      <div class="relative aspect-square w-full cursor-pointer overflow-hidden bg-surface-950" data-preview-trigger>
        <img
          src="${escapeAttr(photo.thumbUrl)}"
          alt="${escapeAttr(photo.name)}"
          crossorigin="anonymous"
          loading="lazy"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span
          class="absolute right-2 top-2 rounded-full bg-slate-950/80 px-2 py-0.5 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-500/40 backdrop-blur-sm"
          title="Jarak Euclidean: ${distance.toFixed(3)}"
        >
          ${similarity}% cocok
        </span>
      </div>
      <div class="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <p class="truncate text-xs font-medium text-slate-200" title="${escapeAttr(photo.name)}">
          ${escapeHtml(photo.name)}
        </p>
        <a
          href="${escapeAttr(photo.downloadUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 ring-1 ring-inset ring-sky-500/30 transition hover:bg-sky-500 hover:text-slate-950"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Unduh Asli
        </a>
      </div>
    `;

    const previewTrigger = card.querySelector('[data-preview-trigger]');
    previewTrigger.addEventListener('click', () => {
      openLightbox(photo, similarity, distance);
    });

    el.galleryGrid.appendChild(card);
  }

  function openLightbox(photo, similarity, distance) {
    el.lightboxTitle.textContent = photo.name;
    el.lightboxMeta.textContent = `Tingkat kemiripan ${similarity}% (jarak: ${distance.toFixed(3)})`;
    el.lightboxImg.src = photo.thumbUrl;
    el.lightboxDownloadBtn.href = photo.downloadUrl;
    el.lightboxDialog.showModal();
  }

  function updateProgressUI(scanned, total, matched, failed, customLabel = '') {
    const pct = total > 0 ? Math.round((scanned / total) * 100) : 0;
    el.progressText.textContent = customLabel || `Memindai ${scanned} dari ${total} foto...`;
    el.progressPercent.textContent = `${pct}%`;
    el.progressBarFill.style.width = `${pct}%`;
    el.statTotal.textContent = String(total);
    el.statScanned.textContent = String(scanned);
    el.statMatched.textContent = String(matched);
    el.statFailed.textContent = String(failed);
    el.galleryCount.textContent = String(matched);
  }

  async function startScan() {
    hideAlert();

    if (!state.apiUrl) {
      showAlert('URL Server API belum diatur. Klik ikon ⚙️ di pojok kanan atas untuk mengaturnya.', 'warning');
      openSettingsModal();
      return;
    }

    if (!state.folderId) {
      showAlert('Masukkan tautan folder Google Drive publik yang valid terlebih dahulu.', 'warning');
      return;
    }

    if (!state.referenceDescriptor) {
      showAlert('Unggah atau ambil foto selfie wajah patokan yang valid terlebih dahulu.', 'warning');
      return;
    }

    if (!state.aiReady) {
      showAlert('Model AI masih dimuat. Tunggu hingga status AI berubah menjadi Siap.', 'info');
      return;
    }

    state.isScanning = true;
    state.abortRequested = false;
    updateScanButtonState();
    el.startScanLabel.textContent = 'Sedang Memindai...';
    el.stopScanBtn.classList.remove('hidden');

    // Reset galeri & tampilkan section hasil
    el.resultsSection.classList.remove('hidden');
    el.galleryGrid.innerHTML = '';
    el.galleryEmpty.classList.remove('hidden');
    el.galleryEmptyText.textContent = 'Mengambil daftar foto dari Google Drive...';
    updateProgressUI(0, 0, 0, 0, 'Menghubungi server Apps Script...');

    el.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const separator = state.apiUrl.includes('?') ? '&' : '?';
      const endpoint = `${state.apiUrl}${separator}folderId=${encodeURIComponent(state.folderId)}`;

      const response = await fetch(endpoint, { method: 'GET' });
      if (!response.ok) {
        throw new Error(`Server merespons dengan status HTTP ${response.status}.`);
      }

      const payload = await response.json();
      const photos = normalizePhotoList(payload);

      if (photos.length === 0) {
        updateProgressUI(0, 0, 0, 0, 'Tidak ada foto ditemukan di folder ini.');
        el.galleryEmptyText.textContent = 'Folder Google Drive tidak berisi foto atau tidak dapat diakses publik.';
        showAlert('Tidak ditemukan file foto di folder Google Drive tersebut.', 'warning');
        return;
      }

      const labeledDescriptor = new faceapi.LabeledFaceDescriptors('target', [state.referenceDescriptor]);
      const faceMatcher = new faceapi.FaceMatcher([labeledDescriptor], state.threshold);

      let scanned = 0;
      let matched = 0;
      let failed = 0;
      const total = photos.length;

      el.galleryEmptyText.textContent = 'Menunggu foto yang cocok dengan wajah patokan...';
      updateProgressUI(0, total, 0, 0);

      for (const photo of photos) {
        if (state.abortRequested) {
          break;
        }

        try {
          const img = await loadCorsImage(photo.thumbUrl);
          const detections = await faceapi
            .detectAllFaces(img)
            .withFaceLandmarks()
            .withFaceDescriptors();

          if (detections && detections.length > 0) {
            let bestDistance = Infinity;
            for (const det of detections) {
              const bestMatch = faceMatcher.findBestMatch(det.descriptor);
              if (bestMatch.label !== 'unknown' && bestMatch.distance < bestDistance) {
                bestDistance = bestMatch.distance;
              }
            }

            if (bestDistance <= state.threshold) {
              matched += 1;
              appendMatchedCard(photo, bestDistance);
            }
          }
        } catch (imgErr) {
          console.warn(`Lewati foto "${photo.name}":`, imgErr.message);
          failed += 1;
        }

        scanned += 1;
        updateProgressUI(scanned, total, matched, failed);

        // Beri jeda singkat ke main thread agar UI tetap responsif
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      if (state.abortRequested) {
        updateProgressUI(scanned, total, matched, failed, `Pemindaian dihentikan (${scanned} dari ${total} foto dipindai).`);
        showAlert(`Pemindaian dihentikan. Ditemukan ${matched} foto yang cocok sejauh ini.`, 'info');
      } else {
        updateProgressUI(scanned, total, matched, failed, `Selesai! ${matched} foto cocok ditemukan dari ${total} foto.`);
        if (matched === 0) {
          el.galleryEmptyText.textContent = 'Tidak ada foto yang cocok ditemukan. Coba geser slider toleransi sedikit lebih longgar.';
          showAlert('Pemindaian selesai, namun belum ada foto yang cocok. Coba naikkan toleransi kemiripan.', 'info');
        } else {
          showAlert(`Pemindaian selesai! Ditemukan ${matched} foto yang cocok.`, 'success');
        }
      }
    } catch (err) {
      console.error('Error saat memindai:', err);
      updateProgressUI(0, 0, 0, 0, 'Pemindaian gagal.');
      el.galleryEmptyText.textContent = 'Terjadi kesalahan saat mengambil daftar foto.';
      showAlert(`Gagal memproses folder: ${err.message}`, 'error');
    } finally {
      state.isScanning = false;
      state.abortRequested = false;
      el.startScanLabel.textContent = 'Mulai Pindai Foto';
      el.stopScanBtn.classList.add('hidden');
      updateScanButtonState();
    }
  }

  // =========================================================================
  // Helper Sanitasi HTML
  // =========================================================================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  // =========================================================================
  // Event Listeners & Inisialisasi
  // =========================================================================
  function bindDialogBackdropDismiss(dialogEl, onClose) {
    dialogEl.addEventListener('click', (event) => {
      if (event.target === dialogEl) {
        if (onClose) onClose();
        else dialogEl.close();
      }
    });
  }

  function bindEvents() {
    // Settings modal
    el.openSettingsBtn.addEventListener('click', openSettingsModal);
    el.apiStatusBadge.addEventListener('click', openSettingsModal);
    el.closeSettingsBtn.addEventListener('click', () => el.settingsDialog.close());
    el.cancelSettingsBtn.addEventListener('click', () => el.settingsDialog.close());
    el.settingsForm.addEventListener('submit', handleSaveApiUrl);
    el.clearApiBtn.addEventListener('click', handleClearApiUrl);
    bindDialogBackdropDismiss(el.settingsDialog);

    // Drive URL input
    el.driveUrlInput.addEventListener('input', handleDriveInputChange);
    el.clearDriveBtn.addEventListener('click', () => {
      el.driveUrlInput.value = '';
      handleDriveInputChange();
      el.driveUrlInput.focus();
    });

    // Selfie upload & drag-and-drop
    el.uploadTriggerBtn.addEventListener('click', () => el.selfieFileInput.click());
    el.selfieFileInput.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) loadReferenceImageFromBlob(file);
    });
    el.removeSelfieBtn.addEventListener('click', resetReferenceSelfie);

    el.selfieDropzone.addEventListener('dragover', (event) => {
      event.preventDefault();
      el.selfieDropzone.classList.add('border-sky-400', 'bg-surface-950');
    });
    el.selfieDropzone.addEventListener('dragleave', () => {
      el.selfieDropzone.classList.remove('border-sky-400', 'bg-surface-950');
    });
    el.selfieDropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      el.selfieDropzone.classList.remove('border-sky-400', 'bg-surface-950');
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) loadReferenceImageFromBlob(file);
    });

    // Camera modal
    el.openCameraBtn.addEventListener('click', openCameraModal);
    el.closeCameraBtn.addEventListener('click', closeCameraModal);
    el.cameraDialog.addEventListener('cancel', stopCameraStream);
    bindDialogBackdropDismiss(el.cameraDialog, closeCameraModal);
    el.capturePhotoBtn.addEventListener('click', captureCameraPhoto);
    el.switchCameraBtn.addEventListener('click', async () => {
      state.facingMode = state.facingMode === 'user' ? 'environment' : 'user';
      await startCamera();
    });

    // Lightbox modal
    el.closeLightboxBtn.addEventListener('click', () => el.lightboxDialog.close());
    bindDialogBackdropDismiss(el.lightboxDialog);

    // Threshold slider
    el.thresholdSlider.addEventListener('input', (event) => {
      state.threshold = parseFloat(event.target.value);
      el.thresholdValue.textContent = state.threshold.toFixed(2);
    });

    // Scan controls
    el.startScanBtn.addEventListener('click', startScan);
    el.stopScanBtn.addEventListener('click', () => {
      state.abortRequested = true;
      el.progressText.textContent = 'Menghentikan pemindaian...';
    });
  }

  function init() {
    bindEvents();
    resolveApiUrl();
    loadFaceApiModels();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
