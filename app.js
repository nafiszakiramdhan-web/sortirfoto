(() => {
  'use strict';

  // =========================================================================
  // Konstanta & State Aplikasi
  // =========================================================================
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
  const STORAGE_KEY_API_URL = 'sortirfoto_api_url';
  const DEFAULT_THRESHOLD = 0.52;
  const DEFAULT_WATERMARK_TEXT = "Fixlens Festival • Bingkai Bisu '26";
  const SCAN_CONCURRENCY = 6;
  const IDB_NAME = 'SortirFotoCacheDB';
  const IDB_VERSION = 1;
  const IDB_STORE = 'descriptors';
  // Potongan Base64 endpoint bawaan agar otomatis terhubung tanpa mengekspos URL mentah di repositori
  const DEFAULT_ENDPOINT_B64 = [
    'aHR0cHM6Ly9zY3JpcHQuZ29vZ2xlLmNvbS9tYWNyb3Mvcy9BS2Z5',
    'Y2J4UlRFdGs2eU1YSks5bUFQbldZR2U3SWZVZjFYSk1ZSGl1MUZz',
    'N1J0VDRZTi1JZDBuakVTZ1NXbmUzTndIQThmVWtRQS9leGVj',
  ];

  const state = {
    aiReady: false,
    apiUrl: '',
    apiSource: 'none', // 'query' | 'localStorage' | 'config' | 'none'
    folderId: '',
    referenceDescriptor: null,
    referenceObjectUrl: null,
    threshold: DEFAULT_THRESHOLD,
    watermarkText: DEFAULT_WATERMARK_TEXT,
    watermarkEnabled: true,
    activeLightboxPhoto: null,
    isScanning: false,
    abortRequested: false,
    matchedPhotos: [],
    cameraStream: null,
    facingMode: 'user',
  };

  // =========================================================================
  // Elemen DOM
  // =========================================================================
  const el = {
    // Header status
    aiStatusBadge: document.getElementById('ai-status-badge'),
    aiStatusDot: document.getElementById('ai-status-dot'),
    aiStatusText: document.getElementById('ai-status-text'),
    apiStatusBadge: document.getElementById('api-status-badge'),
    apiStatusDot: document.getElementById('api-status-dot'),
    apiStatusText: document.getElementById('api-status-text'),
    openSettingsBtn: document.getElementById('open-settings-btn'),

    // Alert
    appAlert: document.getElementById('app-alert'),

    // Drive input
    driveUrlInput: document.getElementById('drive-url-input'),
    clearDriveBtn: document.getElementById('clear-drive-btn'),
    folderValidIcon: document.getElementById('folder-valid-icon'),
    folderIdFeedback: document.getElementById('folder-id-feedback'),

    // Selfie input
    selfieFileInput: document.getElementById('selfie-file-input'),
    selfieDropzone: document.getElementById('selfie-dropzone'),
    uploadTriggerBtn: document.getElementById('upload-trigger-btn'),
    openCameraBtn: document.getElementById('open-camera-btn'),
    selfiePreviewContainer: document.getElementById('selfie-preview-container'),
    selfiePreviewImg: document.getElementById('selfie-preview-img'),
    selfieFaceBadge: document.getElementById('selfie-face-badge'),
    selfieFaceHint: document.getElementById('selfie-face-hint'),
    removeSelfieBtn: document.getElementById('remove-selfie-btn'),

    // Threshold, Watermark & Scan CTA
    thresholdSlider: document.getElementById('threshold-slider'),
    thresholdValue: document.getElementById('threshold-value'),
    watermarkInput: document.getElementById('watermark-input'),
    watermarkEnabled: document.getElementById('watermark-enabled'),
    startScanBtn: document.getElementById('start-scan-btn'),
    startScanLabel: document.getElementById('start-scan-label'),
    stopScanBtn: document.getElementById('stop-scan-btn'),

    // Live Scanning Card & Gallery
    resultsSection: document.getElementById('results-section'),
    currentScanThumb: document.getElementById('current-scan-thumb'),
    currentScanPlaceholder: document.getElementById('current-scan-placeholder'),
    progressText: document.getElementById('progress-text'),
    currentPhotoName: document.getElementById('current-photo-name'),
    progressPercent: document.getElementById('progress-percent'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    statMatched: document.getElementById('stat-matched'),
    galleryCount: document.getElementById('gallery-count'),
    downloadZipBtn: document.getElementById('download-zip-btn'),
    downloadZipLabel: document.getElementById('download-zip-label'),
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
    lightboxWatermarkPreview: document.getElementById('lightbox-watermark-preview'),
    lightboxDownloadBtn: document.getElementById('lightbox-download-btn'),
    lightboxDownloadLabel: document.getElementById('lightbox-download-label'),
    closeLightboxBtn: document.getElementById('close-lightbox-btn'),
  };

  // =========================================================================
  // Utilitas UI & Alert
  // =========================================================================
  function showAlert(message, type = 'info') {
    const styles = {
      info: 'border-blue-200 bg-blue-50 text-blue-800',
      success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      warning: 'border-amber-200 bg-amber-50 text-amber-800',
      error: 'border-rose-200 bg-rose-50 text-rose-800',
    };
    el.appAlert.className = `mx-auto mb-6 max-w-4xl rounded-2xl border px-4 py-3 text-sm ${styles[type] || styles.info}`;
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
  // 1. Query parameter ?api=... (simpan ke localStorage + bersihkan URL)
  // 2. localStorage ('sortirfoto_api_url')
  // 3. CONFIG.APPS_SCRIPT_URL (dari config.local.js jika tersedia)
  // 4. Endpoint bawaan terenkode Base64 (otomatis terhubung)
  // =========================================================================
  function getDefaultEndpointUrl() {
    try {
      return atob(DEFAULT_ENDPOINT_B64.join('')).trim();
    } catch {
      return '';
    }
  }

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
        // Abaikan jika storage diblokir
      }

      params.delete('api');
      const remainingQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);

      state.apiUrl = queryApi;
      state.apiSource = 'query';
      updateApiStatusUI();
      showAlert('URL Server API berhasil diterapkan dan disimpan di browser Anda.', 'success');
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

    const builtInUrl = getDefaultEndpointUrl();
    if (builtInUrl && isValidHttpUrl(builtInUrl)) {
      state.apiUrl = builtInUrl;
      state.apiSource = 'builtin';
      updateApiStatusUI();
      return;
    }

    state.apiUrl = '';
    state.apiSource = 'none';
    updateApiStatusUI();
  }

  function updateApiStatusUI() {
    const sourceLabels = {
      query: 'Parameter URL (tersimpan di browser)',
      localStorage: 'Penyimpanan Browser (localStorage)',
      config: 'Konfigurasi Lokal (config.local.js)',
      builtin: 'Server Bawaan (Terhubung Otomatis)',
      none: 'Belum diatur',
    };

    if (state.apiUrl) {
      el.apiStatusBadge.className =
        'hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100/70';
      el.apiStatusDot.className = 'h-1.5 w-1.5 rounded-full bg-emerald-500';
      el.apiStatusText.textContent = 'Server Terhubung';
      el.settingsSourceInfo.innerHTML = `Sumber aktif: <strong class="text-emerald-700">${sourceLabels[state.apiSource]}</strong>`;
    } else {
      el.apiStatusBadge.className =
        'hidden sm:inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100/70';
      el.apiStatusDot.className = 'h-1.5 w-1.5 rounded-full bg-rose-500';
      el.apiStatusText.textContent = 'Server Belum Diatur';
      el.settingsSourceInfo.innerHTML = 'Sumber aktif: <strong class="text-rose-600">Belum diatur</strong>';
    }

    updateScanButtonState();
  }

  function openSettingsModal() {
    el.apiUrlInput.value = state.apiSource === 'builtin' ? '' : state.apiUrl || '';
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
    showAlert('URL Server API berhasil disimpan di browser.', 'success');
  }

  function handleClearApiUrl() {
    try {
      localStorage.removeItem(STORAGE_KEY_API_URL);
    } catch {
      // Abaikan
    }

    const fallbackLocal = getLocalConfigUrl();
    const builtInUrl = getDefaultEndpointUrl();
    if (fallbackLocal && isValidHttpUrl(fallbackLocal)) {
      state.apiUrl = fallbackLocal;
      state.apiSource = 'config';
    } else if (builtInUrl && isValidHttpUrl(builtInUrl)) {
      state.apiUrl = builtInUrl;
      state.apiSource = 'builtin';
    } else {
      state.apiUrl = '';
      state.apiSource = 'none';
    }

    el.apiUrlInput.value = state.apiSource === 'builtin' ? '' : state.apiUrl;
    updateApiStatusUI();
    showAlert('URL custom dihapus. Aplikasi kembali menggunakan server bawaan.', 'info');
  }

  // =========================================================================
  // Pemuatan Model AI (@vladmandic/face-api)
  // =========================================================================
  async function loadFaceApiModels() {
    el.aiStatusBadge.className =
      'inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700';
    el.aiStatusDot.className = 'h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse';
    el.aiStatusText.textContent = 'Memuat AI...';

    try {
      if (typeof faceapi === 'undefined') {
        throw new Error('Library face-api gagal dimuat dari CDN.');
      }

      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);

      state.aiReady = true;
      el.aiStatusBadge.className =
        'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700';
      el.aiStatusDot.className = 'h-1.5 w-1.5 rounded-full bg-emerald-500';
      el.aiStatusText.textContent = 'AI Siap';
      updateScanButtonState();

      if (el.selfiePreviewImg.src && !el.selfiePreviewContainer.classList.contains('hidden') && !state.referenceDescriptor) {
        await extractReferenceDescriptor();
      }
    } catch (err) {
      console.error('Gagal memuat model AI:', err);
      state.aiReady = false;
      el.aiStatusBadge.className =
        'inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700';
      el.aiStatusDot.className = 'h-1.5 w-1.5 rounded-full bg-rose-500';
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
      el.folderValidIcon.classList.add('hidden');
      el.folderValidIcon.classList.remove('flex');
      el.folderIdFeedback.className = 'mt-2.5 min-h-[20px] text-xs text-slate-500';
      el.folderIdFeedback.textContent = '';
    } else if (folderId) {
      el.folderValidIcon.classList.remove('hidden');
      el.folderValidIcon.classList.add('flex');
      el.folderIdFeedback.className = 'mt-2.5 min-h-[20px] flex items-center gap-1.5 text-xs text-emerald-700';
      el.folderIdFeedback.innerHTML = `<span>Folder ID valid:</span> <code class="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 border border-emerald-200">${escapeHtml(folderId)}</code>`;
    } else {
      el.folderValidIcon.classList.add('hidden');
      el.folderValidIcon.classList.remove('flex');
      el.folderIdFeedback.className = 'mt-2.5 min-h-[20px] text-xs text-amber-700';
      el.folderIdFeedback.textContent = 'Format link folder Google Drive belum dikenali.';
    }

    updateScanButtonState();
  }

  // =========================================================================
  // Input Wajah Patokan (Upload Galeri & Kamera)
  // =========================================================================
  function setSelfieStatus(badgeText, hintText, tone = 'neutral') {
    const badgeStyles = {
      neutral: 'border-slate-200 bg-white text-slate-700',
      success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      warning: 'border-amber-200 bg-amber-50 text-amber-700',
      error: 'border-rose-200 bg-rose-50 text-rose-700',
    };
    el.selfieFaceBadge.className = `inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${badgeStyles[tone] || badgeStyles.neutral}`;
    el.selfieFaceBadge.textContent = badgeText;
    el.selfieFaceHint.textContent = hintText;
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
      showAlert('File harus berupa gambar (JPG, PNG, atau WebP).', 'warning');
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
    setSelfieStatus('Menganalisis wajah...', 'Memuat gambar referensi untuk ekstraksi fitur wajah.', 'neutral');
    updateScanButtonState();

    await new Promise((resolve, reject) => {
      el.selfiePreviewImg.onload = resolve;
      el.selfiePreviewImg.onerror = reject;
      el.selfiePreviewImg.src = state.referenceObjectUrl;
    });

    if (!state.aiReady) {
      setSelfieStatus('Menunggu AI...', 'Foto sudah siap, menunggu model AI selesai dimuat.', 'neutral');
      return;
    }

    await extractReferenceDescriptor();
  }

  async function extractReferenceDescriptor() {
    try {
      setSelfieStatus('Menganalisis wajah...', 'Mendeteksi titik fitur wajah pada foto selfie.', 'neutral');

      const detectorOptions = new faceapi.TinyFaceDetectorOptions({
        inputSize: 224,
        scoreThreshold: 0.45,
      });

      const detections = await faceapi
        .detectAllFaces(el.selfiePreviewImg, detectorOptions)
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (!detections || detections.length === 0) {
        state.referenceDescriptor = null;
        setSelfieStatus(
          'Wajah tidak ditemukan',
          'Gunakan foto selfie yang lebih terang dan menghadap langsung ke kamera.',
          'error'
        );
        updateScanButtonState();
        return;
      }

      detections.sort((a, b) => {
        const areaA = a.detection.box.width * a.detection.box.height;
        const areaB = b.detection.box.width * b.detection.box.height;
        return areaB - areaA;
      });

      state.referenceDescriptor = detections[0].descriptor;

      if (detections.length > 1) {
        setSelfieStatus(
          'Wajah terdeteksi ✓',
          `Terdeteksi ${detections.length} wajah; wajah terbesar dipilih sebagai patokan.`,
          'warning'
        );
      } else {
        setSelfieStatus('Wajah terdeteksi ✓', 'Foto patokan siap digunakan untuk pemindaian.', 'success');
      }

      updateScanButtonState();
    } catch (err) {
      console.error('Error ekstraksi wajah patokan:', err);
      state.referenceDescriptor = null;
      setSelfieStatus('Gagal memproses', 'Terjadi kesalahan saat menganalisis foto selfie.', 'error');
      updateScanButtonState();
    }
  }

  // Kamera Selfie
  async function startCamera() {
    stopCameraStream();
    el.cameraError.classList.add('hidden');
    el.cameraError.textContent = '';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.cameraError.textContent = 'Browser tidak mendukung kamera atau halaman tidak dibuka melalui HTTPS.';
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
      el.cameraError.textContent = 'Tidak dapat mengakses kamera. Pastikan izin kamera telah diaktifkan.';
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
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(el.cameraVideo, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    closeCameraModal();

    if (blob) {
      await loadReferenceImageFromBlob(blob);
    }
  }

  // =========================================================================
  // IndexedDB Face Descriptor Cache (SortirFotoCacheDB)
  // =========================================================================
  let cacheDbPromise = null;

  function openCacheDB() {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (cacheDbPromise) {
      return cacheDbPromise;
    }

    cacheDbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(IDB_NAME, IDB_VERSION);
        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'id' });
          }
        };
        request.onsuccess = (event) => resolve(event.target.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return cacheDbPromise;
  }

  function getCachedDescriptors(db, fileId) {
    if (!db || !fileId) return Promise.resolve(null);

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(String(fileId));

        req.onsuccess = () => {
          const record = req.result;
          if (!record || !Array.isArray(record.descriptors)) {
            resolve(null);
            return;
          }
          // Konversi kembali ke Float32Array agar kompatibel dengan FaceMatcher
          const descriptors = record.descriptors.map((arr) =>
            arr instanceof Float32Array ? arr : new Float32Array(arr)
          );
          resolve(descriptors);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  function setCachedDescriptors(db, fileId, descriptors) {
    if (!db || !fileId) return Promise.resolve();

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const serialized = (descriptors || []).map((desc) => Array.from(desc));
        store.put({
          id: String(fileId),
          descriptors: serialized,
          updatedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  function toScanThumbUrl(url) {
    if (!url) return '';
    try {
      // Ubah ukuran thumbnail Google Drive / googleusercontent menjadi =s250 agar ringan
      if (/=s\d+/i.test(url)) {
        return url.replace(/=s\d+[^&?]*/i, '=s250');
      }
      if (/=w\d+/i.test(url)) {
        return url.replace(/=w\d+(-h\d+)?[^&?]*/i, '=s250');
      }
      if (/drive\.google\.com\/thumbnail/i.test(url)) {
        if (/[?&]sz=/i.test(url)) {
          return url.replace(/([?&]sz=)[^&]+/i, '$1w250');
        }
        return `${url}${url.includes('?') ? '&' : '?'}sz=w250`;
      }
      if (/googleusercontent\.com/i.test(url) && !url.includes('=')) {
        return `${url}=s250`;
      }
    } catch {
      // Gunakan URL asli jika gagal memodifikasi
    }
    return url;
  }

  // =========================================================================
  // Fetch Daftar Foto, Live Scanning & Galeri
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
    return Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
  }

  function setCurrentThumbnailPreview(photo) {
    if (!photo || !photo.thumbUrl) {
      el.currentScanThumb.classList.add('hidden');
      el.currentScanPlaceholder.classList.remove('hidden');
      el.currentPhotoName.textContent = 'Menyiapkan daftar foto...';
      return;
    }

    el.currentScanThumb.src = photo.thumbUrl;
    el.currentScanThumb.classList.remove('hidden');
    el.currentScanPlaceholder.classList.add('hidden');
    el.currentPhotoName.textContent = `Memeriksa: ${photo.name}`;
  }

  function appendMatchedCard(photo, distance) {
    el.galleryEmpty.classList.add('hidden');

    const similarity = distanceToSimilarityPercent(distance);
    state.matchedPhotos.push({ ...photo, similarity, distance });
    el.downloadZipBtn.classList.remove('hidden');

    const card = document.createElement('article');
    card.className =
      'card-enter group cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md';

    card.innerHTML = `
      <div class="relative aspect-[4/5] w-full overflow-hidden bg-slate-100">
        <img
          src="${escapeAttr(photo.thumbUrl)}"
          alt="${escapeAttr(photo.name)}"
          crossorigin="anonymous"
          loading="lazy"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <span
          class="absolute right-2.5 top-2.5 rounded-full border border-white/60 bg-white/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-900 shadow-sm backdrop-blur-sm"
          title="Jarak Euclidean: ${distance.toFixed(3)}"
        >
          ${similarity}% Cocok
        </span>
      </div>
      <div class="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <p class="truncate text-xs font-medium text-slate-700" title="${escapeAttr(photo.name)}">
          ${escapeHtml(photo.name)}
        </p>
        <a
          href="${escapeAttr(photo.downloadUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          data-direct-download
          class="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-600"
          title="Download Foto Asli"
          aria-label="Download ${escapeAttr(photo.name)}"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </a>
      </div>
    `;

    card.addEventListener('click', (event) => {
      const dlBtn = event.target.closest('[data-direct-download]');
      if (dlBtn) {
        event.preventDefault();
        downloadSinglePhoto(photo);
        return;
      }
      openLightbox(photo, similarity, distance);
    });

    el.galleryGrid.appendChild(card);
  }

  function updateLightboxWatermarkPreview() {
    const text = state.watermarkEnabled ? state.watermarkText.trim() : '';
    el.lightboxWatermarkPreview.textContent = text;
    el.lightboxWatermarkPreview.classList.toggle('hidden', !text);
  }

  function openLightbox(photo, similarity, distance) {
    state.activeLightboxPhoto = photo;
    el.lightboxTitle.textContent = photo.name;
    el.lightboxMeta.textContent = `${similarity}% Cocok • Jarak ${distance.toFixed(3)}`;
    el.lightboxImg.src = photo.thumbUrl;
    updateLightboxWatermarkPreview();
    el.lightboxDialog.showModal();
  }

  function updateProgressUI(scanned, total, matched, customLabel = '') {
    const pct = total > 0 ? Math.round((scanned / total) * 100) : 0;
    el.progressText.textContent = customLabel || `Memindai ${scanned} / ${total} foto`;
    el.progressPercent.textContent = `${pct}%`;
    el.progressBarFill.style.width = `${pct}%`;
    el.statMatched.textContent = String(matched);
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
      showAlert('Model AI masih dimuat. Tunggu hingga status berubah menjadi AI Siap.', 'info');
      return;
    }

    state.isScanning = true;
    state.abortRequested = false;
    state.matchedPhotos = [];
    updateScanButtonState();
    el.startScanLabel.textContent = 'Sedang Memindai...';
    el.stopScanBtn.classList.remove('hidden');
    el.downloadZipBtn.classList.add('hidden');

    // Reset galeri & tampilkan Live Scanning Card
    el.resultsSection.classList.remove('hidden');
    el.galleryGrid.innerHTML = '';
    el.galleryEmpty.classList.remove('hidden');
    el.galleryEmptyText.textContent = 'Mengambil daftar foto dari Google Drive...';
    setCurrentThumbnailPreview(null);
    updateProgressUI(0, 0, 0, 'Menghubungi server Apps Script...');

    el.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const cleanApiUrl = state.apiUrl.trim();
      const separator = cleanApiUrl.includes('?') ? '&' : '?';
      const targetUrl = `${cleanApiUrl}${separator}folderId=${encodeURIComponent(state.folderId)}`;

      let response;
      try {
        response = await fetch(targetUrl, {
          method: 'GET',
          redirect: 'follow',
        });
      } catch (networkErr) {
        throw new Error(
          "Gagal terhubung ke server Apps Script. Pastikan deployment disetel ke 'Anyone' (Siapa saja)."
        );
      }

      if (!response.ok) {
        throw new Error(
          `Gagal terhubung ke server Apps Script (HTTP ${response.status}). Pastikan deployment disetel ke 'Anyone' (Siapa saja).`
        );
      }

      const payload = await response.json();
      const photos = normalizePhotoList(payload);

      if (photos.length === 0) {
        updateProgressUI(0, 0, 0, 'Tidak ada foto ditemukan');
        el.currentPhotoName.textContent = 'Folder kosong atau tidak dapat diakses publik.';
        el.galleryEmptyText.textContent = 'Folder Google Drive tidak berisi foto atau tidak dapat diakses publik.';
        showAlert('Tidak ditemukan file foto di folder Google Drive tersebut.', 'warning');
        return;
      }

      const labeledDescriptor = new faceapi.LabeledFaceDescriptors('target', [state.referenceDescriptor]);
      const faceMatcher = new faceapi.FaceMatcher([labeledDescriptor], state.threshold);
      const tinyOptions = new faceapi.TinyFaceDetectorOptions({
        inputSize: 224,
        scoreThreshold: 0.45,
      });

      const cacheDb = await openCacheDB();

      let scanned = 0;
      let matched = 0;
      let cacheHits = 0;
      let nextIndex = 0;
      const total = photos.length;

      el.galleryEmptyText.textContent = 'Menunggu foto yang cocok dengan wajah patokan...';
      updateProgressUI(0, total, 0);

      async function scanWorker() {
        while (!state.abortRequested) {
          const currentIndex = nextIndex;
          nextIndex += 1;
          if (currentIndex >= total) {
            break;
          }

          const photo = photos[currentIndex];
          let descriptors = null;

          try {
            const cached = await getCachedDescriptors(cacheDb, photo.id);
            if (cached !== null) {
              descriptors = cached;
              cacheHits += 1;
              el.currentPhotoName.textContent = `Dari cache (${cacheHits}): ${photo.name}`;
            } else {
              setCurrentThumbnailPreview(photo);
              const scanUrl = toScanThumbUrl(photo.thumbUrl);
              const img = await loadCorsImage(scanUrl);
              const detections = await faceapi
                .detectAllFaces(img, tinyOptions)
                .withFaceLandmarks()
                .withFaceDescriptors();

              descriptors = (detections || []).map((det) => det.descriptor);
              await setCachedDescriptors(cacheDb, photo.id, descriptors);
            }

            if (!state.abortRequested && descriptors && descriptors.length > 0) {
              let bestDistance = Infinity;
              for (const desc of descriptors) {
                const bestMatch = faceMatcher.findBestMatch(desc);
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
          }

          scanned += 1;
          updateProgressUI(scanned, total, matched);
        }
      }

      const workerCount = Math.min(SCAN_CONCURRENCY, total);
      await Promise.all(Array.from({ length: workerCount }, () => scanWorker()));

      if (state.abortRequested) {
        updateProgressUI(scanned, total, matched, `Dihentikan (${scanned} / ${total} foto)`);
        el.currentPhotoName.textContent = `Ditemukan ${matched} foto cocok sebelum dihentikan (${cacheHits} dari cache).`;
        showAlert(`Pemindaian dihentikan. Ditemukan ${matched} foto yang cocok sejauh ini.`, 'info');
      } else {
        updateProgressUI(scanned, total, matched, `Selesai (${scanned} / ${total} foto)`);
        el.currentPhotoName.textContent = `Selesai memindai seluruh folder • ${matched} foto cocok (${cacheHits} dari cache).`;
        if (matched === 0) {
          el.galleryEmptyText.textContent = 'Belum ada foto yang cocok. Coba atur toleransi kemiripan menjadi lebih longgar.';
          showAlert('Pemindaian selesai, belum ada foto yang cocok ditemukan.', 'info');
        } else {
          showAlert(`Pemindaian selesai! Ditemukan ${matched} foto yang cocok.`, 'success');
        }
      }
    } catch (err) {
      console.error('Error saat memindai:', err);
      updateProgressUI(0, 0, 0, 'Pemindaian gagal');
      el.currentPhotoName.textContent = err.message;
      el.galleryEmptyText.textContent = 'Terjadi kesalahan saat mengambil daftar foto.';
      showAlert(`Gagal memproses folder: ${err.message}`, 'error');
    } finally {
      state.isScanning = false;
      state.abortRequested = false;
      el.startScanLabel.textContent = 'Mulai Cari Foto';
      el.stopScanBtn.classList.add('hidden');
      updateScanButtonState();
    }
  }

  // =========================================================================
  // Watermark Canvas & Download Foto (Tunggal & Massal .ZIP)
  // =========================================================================
  function resolveWatermarkFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.has('wm')) {
      const wmParam = (params.get('wm') || '').trim();
      state.watermarkText = wmParam;
      state.watermarkEnabled = Boolean(wmParam);
    } else {
      state.watermarkText = DEFAULT_WATERMARK_TEXT;
      state.watermarkEnabled = true;
    }

    if (el.watermarkInput) {
      el.watermarkInput.value = state.watermarkText;
    }
    if (el.watermarkEnabled) {
      el.watermarkEnabled.checked = state.watermarkEnabled;
    }
  }

  async function applyWatermarkToBlob(blob) {
    const text = state.watermarkEnabled ? state.watermarkText.trim() : '';
    if (!text) {
      return blob;
    }

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;

      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Posisi default: Pojok Kanan Bawah dengan font bersih, putih semi-transparan, & bayangan halus
      const baseSize = Math.min(canvas.width, canvas.height);
      const fontSize = Math.max(16, Math.round(baseSize * 0.026));
      const padding = Math.max(18, Math.round(fontSize * 1.1));

      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';

      ctx.fillText(text, canvas.width - padding, canvas.height - padding);

      const mimeType = blob.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const watermarkedBlob = await new Promise((resolve) =>
        canvas.toBlob((result) => resolve(result || blob), mimeType, 0.94)
      );
      return watermarkedBlob;
    } catch {
      return blob;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function fetchImageBlobForDownload(photo) {
    for (const candidateUrl of [photo.downloadUrl, photo.thumbUrl]) {
      if (!candidateUrl) continue;
      try {
        const resp = await fetch(candidateUrl, { mode: 'cors' });
        if (resp.ok) {
          const fetchedBlob = await resp.blob();
          if (fetchedBlob && fetchedBlob.size > 0 && fetchedBlob.type.startsWith('image/')) {
            return await applyWatermarkToBlob(fetchedBlob);
          }
        }
      } catch {
        // Fallback ke kandidat URL berikutnya
      }
    }
    return null;
  }

  function triggerBlobDownload(blob, filename) {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }

  async function downloadSinglePhoto(photo) {
    if (!photo) return;

    const shouldWatermark = state.watermarkEnabled && Boolean(state.watermarkText.trim());
    if (!shouldWatermark) {
      window.open(photo.downloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    el.lightboxDownloadBtn.disabled = true;
    if (el.lightboxDownloadLabel) {
      el.lightboxDownloadLabel.textContent = 'Memproses Watermark...';
    }

    try {
      const processedBlob = await fetchImageBlobForDownload(photo);
      if (processedBlob) {
        triggerBlobDownload(processedBlob, photo.name || 'SortirFoto.jpg');
      } else {
        window.open(photo.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      el.lightboxDownloadBtn.disabled = false;
      if (el.lightboxDownloadLabel) {
        el.lightboxDownloadLabel.textContent = 'Download Foto Asli';
      }
    }
  }

  async function downloadAllAsZip() {
    if (state.matchedPhotos.length === 0) return;

    if (typeof JSZip === 'undefined') {
      showAlert('Library JSZip belum siap. Muat ulang halaman lalu coba lagi.', 'error');
      return;
    }

    el.downloadZipBtn.disabled = true;
    const total = state.matchedPhotos.length;
    const zip = new JSZip();
    const usedNames = new Map();
    let addedCount = 0;

    try {
      for (let i = 0; i < total; i += 1) {
        const photo = state.matchedPhotos[i];
        el.downloadZipLabel.textContent = `Menyiapkan ZIP (${i + 1}/${total})...`;

        const blob = await fetchImageBlobForDownload(photo);
        if (blob) {
          const safeName = makeUniqueFilename(photo.name || `foto-${i + 1}.jpg`, usedNames);
          zip.file(safeName, blob);
          addedCount += 1;
        }
      }

      if (addedCount === 0) {
        showAlert('Browser tidak diizinkan mengunduh file lintas-origin secara langsung ke ZIP. Gunakan tombol Download pada masing-masing foto.', 'warning');
        return;
      }

      el.downloadZipLabel.textContent = 'Membuat file ZIP...';
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, `SortirFoto-${state.folderId || 'hasil'}.zip`);

      showAlert(`Berhasil mengemas ${addedCount} dari ${total} foto ke dalam arsip ZIP.`, 'success');
    } catch (err) {
      console.error('Gagal membuat ZIP:', err);
      showAlert(`Gagal membuat file ZIP: ${err.message}`, 'error');
    } finally {
      el.downloadZipBtn.disabled = false;
      el.downloadZipLabel.textContent = 'Download Semua (.ZIP)';
    }
  }

  function makeUniqueFilename(rawName, usedNames) {
    const clean = rawName.replace(/[<>:"/\\|?*]+/g, '_');
    const count = usedNames.get(clean) || 0;
    usedNames.set(clean, count + 1);
    if (count === 0) return clean;

    const dotIndex = clean.lastIndexOf('.');
    if (dotIndex > 0) {
      return `${clean.slice(0, dotIndex)} (${count})${clean.slice(dotIndex)}`;
    }
    return `${clean} (${count})`;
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
      el.selfieDropzone.classList.add('border-blue-500', 'bg-blue-50/60');
    });
    el.selfieDropzone.addEventListener('dragleave', () => {
      el.selfieDropzone.classList.remove('border-blue-500', 'bg-blue-50/60');
    });
    el.selfieDropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      el.selfieDropzone.classList.remove('border-blue-500', 'bg-blue-50/60');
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
    el.lightboxDownloadBtn.addEventListener('click', () => downloadSinglePhoto(state.activeLightboxPhoto));
    bindDialogBackdropDismiss(el.lightboxDialog);

    // Threshold slider & Watermark
    el.thresholdSlider.addEventListener('input', (event) => {
      state.threshold = parseFloat(event.target.value);
      el.thresholdValue.textContent = state.threshold.toFixed(2);
    });

    el.watermarkInput.addEventListener('input', (event) => {
      state.watermarkText = event.target.value;
      if (el.lightboxDialog.open) {
        updateLightboxWatermarkPreview();
      }
    });

    el.watermarkEnabled.addEventListener('change', (event) => {
      state.watermarkEnabled = event.target.checked;
      if (el.lightboxDialog.open) {
        updateLightboxWatermarkPreview();
      }
    });

    // Scan & ZIP controls
    el.startScanBtn.addEventListener('click', startScan);
    el.stopScanBtn.addEventListener('click', () => {
      state.abortRequested = true;
      el.progressText.textContent = 'Menghentikan pemindaian...';
    });
    el.downloadZipBtn.addEventListener('click', downloadAllAsZip);
  }

  function init() {
    bindEvents();
    resolveWatermarkFromUrl();
    resolveApiUrl();
    loadFaceApiModels();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
