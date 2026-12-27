/**
 * Shared dark media player card & bottom transport bar
 * @module components/ui/mediaPlayerCard
 */
import { validateVideoUrl } from '../../js/videoSourceManager.js';

function safePlay(videoEl) {
    try {
        const playPromise = videoEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
        }
    } catch {}
}

/**
 * Creates a standardized bottom transport bar for video playback.
 * @param {HTMLVideoElement} videoEl
 * @param {{ onReplay?: () => void, showTenSecondSteps?: boolean }} [options]
 * @returns {HTMLDivElement}
 */
export function createVideoTransportBar(videoEl, options = {}) {
    const bar = document.createElement('div');
    bar.id = 'video-transport-bar';
    bar.className = 'media-transport-bar';

    const tenSecBack = options.showTenSecondSteps
        ? `<button type="button" id="rewind-10s" class="media-transport-btn" aria-label="Rewind 10 seconds" title="Rewind 10s">-10s</button>`
        : '';
    const tenSecFwd = options.showTenSecondSteps
        ? `<button type="button" id="forward-10s" class="media-transport-btn" aria-label="Forward 10 seconds" title="Forward 10s">+10s</button>`
        : '';

    bar.innerHTML = `
        <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="replay-btn" class="media-transport-btn font-medium" title="Replay current clip">
                <i class="fas fa-rotate-left text-[11px] mr-1" aria-hidden="true"></i>Replay
            </button>
            ${tenSecBack}
            <button type="button" id="back-5s" class="media-transport-btn" title="Back 5s">-5s</button>
            <button type="button" id="fwd-5s" class="media-transport-btn" title="Forward 5s">+5s</button>
            ${tenSecFwd}
        </div>
        <div class="media-speed-group" role="group" aria-label="Playback speed">
            <button type="button" data-speed="1" class="media-speed-btn is-active">1x</button>
            <button type="button" data-speed="1.5" class="media-speed-btn">1.5x</button>
            <button type="button" data-speed="2" class="media-speed-btn">2x</button>
        </div>
    `;

    bar.querySelector('#replay-btn')?.addEventListener('click', () => {
        if (options.onReplay) options.onReplay();
    });
    bar.querySelector('#rewind-10s')?.addEventListener('click', () => {
        videoEl.currentTime = Math.max(0, videoEl.currentTime - 10);
    });
    bar.querySelector('#back-5s')?.addEventListener('click', () => {
        videoEl.currentTime = Math.max(0, videoEl.currentTime - 5);
    });
    bar.querySelector('#fwd-5s')?.addEventListener('click', () => {
        videoEl.currentTime = Math.min(videoEl.duration || 999999, videoEl.currentTime + 5);
    });
    bar.querySelector('#forward-10s')?.addEventListener('click', () => {
        videoEl.currentTime = Math.min(videoEl.duration || 999999, videoEl.currentTime + 10);
    });

    bar.querySelectorAll('[data-speed]').forEach((btn) => {
        btn.addEventListener('click', () => {
            bar.querySelectorAll('[data-speed]').forEach((b) => b.classList.remove('is-active'));
            btn.classList.add('is-active');
            videoEl.playbackRate = Number(btn.getAttribute('data-speed')) || 1;
        });
    });

    return bar;
}

/**
 * Creates a standardized dark media player card with source bar, empty overlay, and transport bar.
 * @param {{ cardId?: string, videoId?: string, stageClassName?: string, storage?: Storage, storageKey?: string, initialUrl?: string, emptyDescription?: string, showTenSecondSteps?: boolean, stageOverlays?: HTMLElement[], getActiveEntry?: () => object|null, onReplay?: () => void, onUrlSubmit?: (url: string, validation: object) => void, onFileSelect?: (file: File) => void, onClear?: () => void }} [options]
 * @returns {HTMLDivElement & { videoEl: HTMLVideoElement, transportBar: HTMLDivElement, seekTo: (seconds: number) => void, setVideoUrl: (rawUrl: string, opts?: { silent?: boolean, autoPlay?: boolean }) => boolean, clearVideo: (opts?: { silent?: boolean }) => void, toggleUrlBar: (forceState?: boolean) => void }}
 */
export function createMediaPlayerCard(options = {}) {
    const card = document.createElement('div');
    card.id = options.cardId || 'sequence-video-card';
    card.className = 'media-card';

    const fileInput = document.createElement('input');
    fileInput.id = 'video-file-input';
    fileInput.type = 'file';
    fileInput.accept = 'video/*';
    fileInput.className = 'hidden';

    const header = document.createElement('div');
    header.className = 'media-card-header';
    header.innerHTML = `
        <div class="flex items-center gap-1.5 min-w-0">
            <i class="fas fa-video text-slate-400 text-[11px]" aria-hidden="true"></i>
            <span id="video-filename" class="text-slate-400 truncate max-w-[190px]" title="No video attached">No video attached</span>
        </div>
        <div class="flex items-center gap-1.5 flex-shrink-0" id="video-source-actions">
            <button type="button" id="btn-attach-file" class="media-header-btn" title="Attach local video file from disk">
                <i class="fas fa-folder-open mr-1 text-[10px]" aria-hidden="true"></i>File
            </button>
            <button type="button" id="btn-toggle-url" class="media-header-btn" title="Load video from cloud URL">
                <i class="fas fa-link mr-1 text-[10px]" aria-hidden="true"></i>URL
            </button>
            <button type="button" id="btn-clear-video" class="media-header-btn text-slate-400 hover:text-rose-400 hidden" title="Detach video" aria-label="Detach video">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
        </div>
    `;

    const urlBar = document.createElement('div');
    urlBar.id = 'video-url-bar';
    urlBar.className = 'hidden p-2 bg-slate-900 border-b border-slate-800 flex flex-col gap-1 text-xs';
    urlBar.innerHTML = `
        <div class="flex items-center gap-1.5">
            <i class="fas fa-link text-slate-400 text-xs ml-1" aria-hidden="true"></i>
            <input type="url" id="video-url-input" placeholder="Enter video stream URL (https://...)" class="flex-1 px-2.5 py-1.5 rounded border border-slate-700 bg-slate-950 text-white text-xs placeholder:text-slate-500">
            <button type="button" id="btn-load-url" class="btn btn-primary btn-compact text-xs font-semibold">Load</button>
            <button type="button" id="btn-cancel-url" class="btn btn-ghost btn-compact text-xs text-slate-400 hover:text-white" aria-label="Cancel URL">✕</button>
        </div>
        <p id="video-url-error" class="hidden text-[11px] text-rose-400 pl-6" role="alert"></p>
    `;

    const stage = document.createElement('div');
    stage.className = options.stageClassName ? `media-card-stage ${options.stageClassName}` : 'media-card-stage';

    const videoEl = document.createElement('video');
    if (options.videoId) videoEl.id = options.videoId;
    videoEl.className = 'w-full h-full object-contain';
    videoEl.controls = true;
    videoEl.preload = 'metadata';
    videoEl.playsInline = true;
    videoEl.setAttribute('aria-label', 'Video player');

    const emptyOverlay = document.createElement('div');
    emptyOverlay.id = 'video-empty-overlay';
    emptyOverlay.className = 'media-card-empty-overlay';
    emptyOverlay.innerHTML = `
        <div class="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-slate-800/80 flex items-center justify-center mb-2 sm:mb-3 text-slate-400">
            <i class="fas fa-video text-base sm:text-lg" aria-hidden="true"></i>
        </div>
        <p class="text-sm font-semibold text-white mb-2 sm:mb-1">No Video Attached</p>
        <p class="hidden sm:block text-xs text-slate-400 max-w-xs mb-4" data-empty-desc></p>
        <div class="flex flex-wrap items-center justify-center gap-2">
            <button type="button" data-trigger-url class="btn btn-primary btn-compact text-xs font-semibold min-h-[44px] sm:min-h-[36px] px-3.5">
                <i class="fas fa-link mr-1.5 text-[11px]" aria-hidden="true"></i>Attach Web Video URL
            </button>
            <button type="button" data-trigger-file class="btn btn-secondary btn-compact text-xs font-semibold min-h-[44px] sm:min-h-[36px] px-3.5">
                <i class="fas fa-upload mr-1.5 text-[11px]" aria-hidden="true"></i>Upload Local File
            </button>
        </div>
    `;
    emptyOverlay.querySelector('[data-empty-desc]').textContent =
        options.emptyDescription || 'Attach a web video URL or choose an MP4 recording to review sequences against footage.';

    const transportBar = createVideoTransportBar(videoEl, {
        showTenSecondSteps: Boolean(options.showTenSecondSteps),
        onReplay: () => {
            if (options.onReplay) {
                options.onReplay();
                return;
            }
            const entry = options.getActiveEntry ? options.getActiveEntry() : null;
            if (entry && typeof entry.seekSeconds === 'number') {
                videoEl.currentTime = Math.max(0, entry.seekSeconds);
                safePlay(videoEl);
            }
        }
    });

    stage.append(videoEl, emptyOverlay);
    if (Array.isArray(options.stageOverlays)) {
        options.stageOverlays.forEach((overlayEl) => {
            if (overlayEl) stage.append(overlayEl);
        });
    }
    card.append(header, urlBar, fileInput, stage, transportBar);

    const urlInput = urlBar.querySelector('#video-url-input');
    const urlError = urlBar.querySelector('#video-url-error');

    const updateLoadedState = (isLoaded) => {
        header.querySelector('#btn-clear-video')?.classList.toggle('hidden', !isLoaded);
        emptyOverlay.classList.toggle('hidden', isLoaded);
    };

    const toggleUrlBar = (forceState) => {
        const shouldShow = forceState != null ? Boolean(forceState) : urlBar.classList.contains('hidden');
        urlBar.classList.toggle('hidden', !shouldShow);
        if (!shouldShow && urlError) {
            urlError.classList.add('hidden');
            urlError.textContent = '';
        }
        if (shouldShow && urlInput) {
            setTimeout(() => urlInput.focus(), 50);
        }
    };

    const setVideoUrl = (rawUrl, urlOpts = {}) => {
        const validation = validateVideoUrl(rawUrl);
        if (!validation.valid) {
            if (urlError) {
                urlError.textContent = validation.error || 'Please enter a valid http(s) video URL.';
                urlError.classList.remove('hidden');
            }
            return false;
        }
        if (urlError) {
            urlError.classList.add('hidden');
            urlError.textContent = '';
        }
        const clean = rawUrl.trim();
        videoEl.src = clean;
        const nameEl = header.querySelector('#video-filename');
        if (nameEl) {
            const short = clean.split('/').pop().split('?')[0] || clean;
            nameEl.textContent = `cloud: ${short}`;
            nameEl.title = clean;
            nameEl.className = 'text-blue-300 font-medium truncate max-w-[190px]';
        }
        updateLoadedState(true);
        toggleUrlBar(false);
        if (options.storage && options.storageKey) {
            try { options.storage.setItem(options.storageKey, clean); } catch {}
        }
        if (!urlOpts.silent && typeof options.onUrlSubmit === 'function') {
            options.onUrlSubmit(clean, validation);
        }
        if (urlOpts.autoPlay !== false) {
            safePlay(videoEl);
        }
        return true;
    };

    const clearVideo = (clearOpts = {}) => {
        while (videoEl.firstChild) videoEl.removeChild(videoEl.firstChild);
        videoEl.removeAttribute('src');
        videoEl.load();
        const nameEl = header.querySelector('#video-filename');
        if (nameEl) {
            nameEl.textContent = 'No video attached';
            nameEl.title = 'No video attached';
            nameEl.className = 'text-slate-400 truncate max-w-[190px]';
        }
        updateLoadedState(false);
        toggleUrlBar(false);
        if (options.storage && options.storageKey) {
            try { options.storage.removeItem(options.storageKey); } catch {}
        }
        if (!clearOpts.silent && typeof options.onClear === 'function') {
            options.onClear();
        }
    };

    header.querySelector('#btn-attach-file').addEventListener('click', () => fileInput.click());
    header.querySelector('#btn-toggle-url').addEventListener('click', () => toggleUrlBar());
    header.querySelector('#btn-clear-video').addEventListener('click', () => clearVideo());
    emptyOverlay.querySelector('[data-trigger-url]').addEventListener('click', () => toggleUrlBar(true));
    emptyOverlay.querySelector('[data-trigger-file]').addEventListener('click', () => fileInput.click());

    const submitUrl = () => {
        setVideoUrl(urlInput.value || '');
    };
    urlBar.querySelector('#btn-load-url').addEventListener('click', submitUrl);
    urlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            submitUrl();
        }
    });
    urlBar.querySelector('#btn-cancel-url').addEventListener('click', () => toggleUrlBar(false));

    fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (file.type && !file.type.startsWith('video/')) {
            if (urlError) {
                urlError.textContent = 'Please select a valid video file.';
                urlError.classList.remove('hidden');
                urlBar.classList.remove('hidden');
            }
            return;
        }
        while (videoEl.firstChild) videoEl.removeChild(videoEl.firstChild);
        videoEl.src = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
        const nameEl = header.querySelector('#video-filename');
        if (nameEl) {
            nameEl.textContent = file.name;
            nameEl.title = `Local file: ${file.name}`;
            nameEl.className = 'text-slate-100 font-medium truncate max-w-[190px]';
        }
        updateLoadedState(true);
        toggleUrlBar(false);
        if (typeof options.onFileSelect === 'function') {
            options.onFileSelect(file);
        }
        safePlay(videoEl);
    });

    const initialUrl = options.initialUrl || (options.storage && options.storageKey ? options.storage.getItem(options.storageKey) : null);
    if (initialUrl) {
        setVideoUrl(initialUrl, { silent: true });
    }

    card.videoEl = videoEl;
    card.transportBar = transportBar;
    card.setVideoUrl = setVideoUrl;
    card.clearVideo = clearVideo;
    card.toggleUrlBar = toggleUrlBar;
    card.seekTo = (seconds) => {
        videoEl.currentTime = Math.max(0, seconds);
        safePlay(videoEl);
    };

    return card;
}
