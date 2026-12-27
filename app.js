(function () {
  'use strict';

  const STORAGE_KEYS = {
    SONGS: 'karaoke_book_songs_v2',
    DATA_VER: 'karaoke_book_data_ver_v1',
    BRAND: 'karaoke_book_brand_v2',
    FONT: 'karaoke_book_font_v1'
  };

  const BRANDS = window.KARAOKE_BRANDS || [];
  const CATEGORIES = window.KARAOKE_CATEGORIES || [];
  const CURRENT_DATA_VER = Number(window.SONGS_DATA_VERSION || 1);

  const state = {
    songs: [],
    brandId: 'inyuan',
    category: 'all',
    query: '',
    font: 'large',
    activeSongId: null,
    wakeLock: null,
    confirmCallback: null
  };

  const el = {
    lineBrowserBanner: document.getElementById('lineBrowserBanner'),
    offlineBadge: document.getElementById('offlineBadge'),
    offlineBadgeText: document.getElementById('offlineBadgeText'),
    quickAddBtn: document.getElementById('quickAddBtn'),
    fontToggleBtn: document.getElementById('fontToggleBtn'),
    fontToggleLabel: document.getElementById('fontToggleLabel'),
    openManageBtn: document.getElementById('openManageBtn'),
    brandTabs: document.getElementById('brandTabs'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    doneSearchBtn: document.getElementById('doneSearchBtn'),
    autocompleteList: document.getElementById('autocompleteList'),
    categoryTabs: document.getElementById('categoryTabs'),
    resultCount: document.getElementById('resultCount'),
    listHint: document.getElementById('listHint'),
    songList: document.getElementById('songList'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyDesc: document.getElementById('emptyDesc'),
    resetFilterBtn: document.getElementById('resetFilterBtn'),

    // 超大字全螢幕視窗
    numberModal: document.getElementById('numberModal'),
    modalCategoryTag: document.getElementById('modalCategoryTag'),
    modalEditBtn: document.getElementById('modalEditBtn'),
    modalSongTitle: document.getElementById('modalSongTitle'),
    modalSongSinger: document.getElementById('modalSongSinger'),
    modalSongNote: document.getElementById('modalSongNote'),
    modalBrandSwitcher: document.getElementById('modalBrandSwitcher'),
    giantNumberBox: document.getElementById('giantNumberBox'),
    giantBrandLabel: document.getElementById('giantBrandLabel'),
    giantNumberValue: document.getElementById('giantNumberValue'),
    quickFillNumberBtn: document.getElementById('quickFillNumberBtn'),
    wakeLockHint: document.getElementById('wakeLockHint'),
    modalFavBtn: document.getElementById('modalFavBtn'),
    closeNumberModalBtn: document.getElementById('closeNumberModalBtn'),

    // 管理視窗
    manageModal: document.getElementById('manageModal'),
    closeManageModalBtn: document.getElementById('closeManageModalBtn'),
    openAddSongBtn: document.getElementById('openAddSongBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    importFileInput: document.getElementById('importFileInput'),
    copyBackupTextBtn: document.getElementById('copyBackupTextBtn'),
    togglePasteBoxBtn: document.getElementById('togglePasteBoxBtn'),
    copyFallbackWrap: document.getElementById('copyFallbackWrap'),
    copyFallbackArea: document.getElementById('copyFallbackArea'),
    pasteImportWrap: document.getElementById('pasteImportWrap'),
    pasteImportArea: document.getElementById('pasteImportArea'),
    mergePasteImportBtn: document.getElementById('mergePasteImportBtn'),
    replacePasteImportBtn: document.getElementById('replacePasteImportBtn'),
    resetDefaultBtn: document.getElementById('resetDefaultBtn'),

    // 新增 / 編輯表單
    songFormModal: document.getElementById('songFormModal'),
    songFormTitle: document.getElementById('songFormTitle'),
    closeSongFormBtn: document.getElementById('closeSongFormBtn'),
    songForm: document.getElementById('songForm'),
    editSongId: document.getElementById('editSongId'),
    inputTitle: document.getElementById('inputTitle'),
    inputSinger: document.getElementById('inputSinger'),
    inputCategory: document.getElementById('inputCategory'),
    inputFavorite: document.getElementById('inputFavorite'),
    inputNote: document.getElementById('inputNote'),
    quickNoteTags: document.getElementById('quickNoteTags'),
    deleteSongWrap: document.getElementById('deleteSongWrap'),
    deleteSongBtn: document.getElementById('deleteSongBtn'),

    // 大字確認視窗
    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmMessage: document.getElementById('confirmMessage'),
    confirmOkBtn: document.getElementById('confirmOkBtn'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),

    toast: document.getElementById('toast')
  };

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function cloneDefaultSongs() {
    return JSON.parse(JSON.stringify(window.DEFAULT_SONGS || []));
  }

  // 全形數字轉半形，並移除語音輸入常帶入的空白與標點
  function normalizeQuery(str) {
    return String(str || '')
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[\s。，、？！.,?!·・\-()（）《》「」]/g, '')
      .toLowerCase();
  }

  function normalizeNumber(str) {
    return String(str || '')
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .trim();
  }

  function sanitizeSong(raw, fallbackIdx) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim();
    if (!title) return null;
    const nums = raw.numbers && typeof raw.numbers === 'object' ? raw.numbers : {};
    return {
      id: String(raw.id || 'song-' + Date.now() + '-' + (fallbackIdx || 0)),
      title,
      singer: String(raw.singer || '').trim(),
      category: String(raw.category || '台語').trim() || '台語',
      favorite: !!raw.favorite,
      note: String(raw.note || '').trim(),
      numbers: {
        inyuan: normalizeNumber(nums.inyuan || ''),
        jinsang: normalizeNumber(nums.jinsang || '')
      }
    };
  }

  // 當未來 songs-data.js 版本更新時，自動合併新歌／補上原本空白的歌號，不覆蓋長輩的我的最愛與自訂修改
  function mergeDefaultUpdates(existingSongs) {
    const defaults = cloneDefaultSongs();
    const byId = new Map(existingSongs.map((s) => [s.id, s]));
    const byKey = new Set(existingSongs.map((s) => `${s.title}__${s.category}`));
    let changed = false;

    defaults.forEach((def) => {
      const cur = byId.get(def.id);
      if (cur) {
        if (!cur.numbers) cur.numbers = { inyuan: '', jinsang: '' };
        if (!cur.numbers.inyuan && def.numbers && def.numbers.inyuan) {
          cur.numbers.inyuan = def.numbers.inyuan;
          changed = true;
        }
        if (!cur.numbers.jinsang && def.numbers && def.numbers.jinsang) {
          cur.numbers.jinsang = def.numbers.jinsang;
          changed = true;
        }
        if (!cur.singer && def.singer) {
          cur.singer = def.singer;
          changed = true;
        }
        if (!cur.note && def.note) {
          cur.note = def.note;
          changed = true;
        }
        if (cur.id === 'zh-20' && cur.title === '往後的祝福') {
          cur.title = def.title;
          cur.note = '';
          changed = true;
        }
      } else if (!byKey.has(`${def.title}__${def.category}`)) {
        existingSongs.push(def);
        changed = true;
      }
    });
    return changed;
  }

  function loadState() {
    const savedSongs = safeGet(STORAGE_KEYS.SONGS);
    if (savedSongs) {
      try {
        const parsed = JSON.parse(savedSongs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.songs = parsed.map((s, i) => sanitizeSong(s, i)).filter(Boolean);
        }
      } catch (e) {}
    }

    if (state.songs.length === 0) {
      state.songs = cloneDefaultSongs();
      safeSet(STORAGE_KEYS.DATA_VER, String(CURRENT_DATA_VER));
      saveSongs();
    } else {
      const savedVer = Number(safeGet(STORAGE_KEYS.DATA_VER) || 0);
      if (savedVer < CURRENT_DATA_VER) {
        if (mergeDefaultUpdates(state.songs)) saveSongs();
        safeSet(STORAGE_KEYS.DATA_VER, String(CURRENT_DATA_VER));
      }
    }

    const savedBrand = safeGet(STORAGE_KEYS.BRAND);
    if (savedBrand && BRANDS.some((b) => b.id === savedBrand)) {
      state.brandId = savedBrand;
    }

    const savedFont = safeGet(STORAGE_KEYS.FONT);
    if (savedFont === 'large' || savedFont === 'xlarge') {
      state.font = savedFont;
    }
  }

  function saveSongs() {
    try {
      localStorage.setItem(STORAGE_KEYS.SONGS, JSON.stringify(state.songs));
    } catch (e) {
      showToast('儲存失敗，請檢查手機儲存空間');
    }
  }

  function getCurrentBrand() {
    return BRANDS.find((b) => b.id === state.brandId) || BRANDS[0];
  }

  function applyBrandColor() {
    const brand = getCurrentBrand();
    if (!brand) return;
    document.documentElement.style.setProperty('--brand', brand.color);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', brand.color);
  }

  function applyFontSize() {
    document.documentElement.setAttribute('data-font', state.font);
    el.fontToggleLabel.textContent = state.font === 'xlarge' ? '超大' : '大';
  }

  function renderBrandTabs() {
    el.brandTabs.innerHTML = '';
    BRANDS.forEach((brand) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'brand-tab' + (brand.id === state.brandId ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', brand.id === state.brandId ? 'true' : 'false');
      btn.textContent = brand.id === state.brandId ? `✓ ${brand.name}` : brand.name;
      btn.addEventListener('click', () => {
        state.brandId = brand.id;
        safeSet(STORAGE_KEYS.BRAND, brand.id);
        applyBrandColor();
        renderBrandTabs();
        renderSongList();
        if (state.query.trim()) renderAutocomplete();
      });
      el.brandTabs.appendChild(btn);
    });
  }

  function renderCategoryTabs() {
    el.categoryTabs.innerHTML = '';
    CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'cat-tab' +
        (cat.id === 'fav' ? ' cat-fav' : '') +
        (cat.id === state.category ? ' active' : '');
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        state.category = cat.id;
        renderCategoryTabs();
        renderSongList();
      });
      el.categoryTabs.appendChild(btn);
    });
  }

  // 有輸入搜尋字時自動跨分類找全部歌曲，避免長輩停在「台語」或「★ 最愛」搜不到其他歌
  function getFilteredSongs(forceAllCategories) {
    const qNorm = normalizeQuery(state.query);
    const searchAll = forceAllCategories || Boolean(qNorm);

    const list = state.songs.filter((song) => {
      if (!searchAll) {
        if (state.category === 'fav' && !song.favorite) return false;
        if (state.category !== 'all' && state.category !== 'fav' && song.category !== state.category) {
          return false;
        }
      }
      if (!qNorm) return true;

      const titleMatch = normalizeQuery(song.title).includes(qNorm);
      const singerMatch = normalizeQuery(song.singer).includes(qNorm);
      const noteMatch = normalizeQuery(song.note).includes(qNorm);
      const numbers = song.numbers || {};
      const numMatch = Object.values(numbers).some((num) =>
        normalizeQuery(num).includes(qNorm)
      );
      return titleMatch || singerMatch || noteMatch || numMatch;
    });

    return list.sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return (a.title || '').localeCompare(b.title || '', 'zh-Hant');
    });
  }

  function renderSongList() {
    const hasQuery = Boolean(normalizeQuery(state.query));
    const filtered = getFilteredSongs(false);
    const brand = getCurrentBrand();

    if (hasQuery && state.category !== 'all') {
      el.resultCount.textContent = `全部歌單找到 ${filtered.length} 首（${brand.name}）`;
    } else {
      el.resultCount.textContent = `共 ${filtered.length} 首歌（${brand.name}）`;
    }

    if (filtered.length === 0) {
      el.songList.innerHTML = '';
      if (!hasQuery && state.category === 'fav') {
        el.emptyTitle.textContent = '還沒加入「我的最愛」';
        el.emptyDesc.textContent = '切回「全部」並在歌名右邊點一下 ☆ 星星，就會收藏在這裡！';
        el.resetFilterBtn.textContent = '去看全部歌曲';
      } else if (!hasQuery && state.category !== 'all') {
        el.emptyTitle.textContent = `「${state.category}」目前還沒有歌曲`;
        el.emptyDesc.textContent = `按上方「＋ 新增」就會自動歸類到「${state.category}」喔！`;
        el.resetFilterBtn.textContent = '去看全部歌曲';
      } else {
        el.emptyTitle.textContent = '找不到符合的歌曲';
        el.emptyDesc.textContent = '可按「清除」重找，或按上方「＋ 新增」加入這首歌。';
        el.resetFilterBtn.textContent = '顯示全部歌曲';
      }
      el.emptyState.classList.remove('hidden');
      return;
    }

    el.emptyState.classList.add('hidden');
    el.songList.innerHTML = '';

    filtered.forEach((song) => {
      const card = document.createElement('article');
      card.className = 'song-card';
      card.setAttribute('role', 'listitem');

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'song-card-main';
      mainBtn.addEventListener('click', () => openNumberModal(song.id));

      const info = document.createElement('div');
      info.className = 'song-info';

      const titleEl = document.createElement('div');
      titleEl.className = 'song-title';
      titleEl.textContent = song.title;

      const subEl = document.createElement('div');
      subEl.className = 'song-sub';

      const catPill = document.createElement('span');
      catPill.className = 'cat-pill';
      catPill.textContent = song.category || '其他';
      subEl.appendChild(catPill);

      if (song.singer) {
        const singerSpan = document.createElement('span');
        singerSpan.textContent = song.singer;
        subEl.appendChild(singerSpan);
      }

      if (song.note) {
        const notePill = document.createElement('span');
        notePill.className = 'note-pill';
        notePill.textContent = song.note;
        subEl.appendChild(notePill);
      }

      info.appendChild(titleEl);
      info.appendChild(subEl);

      const numWrap = document.createElement('div');
      numWrap.className = 'song-number-wrap';

      const brandMini = document.createElement('div');
      brandMini.className = 'song-brand-mini';
      brandMini.textContent = brand.name;

      const numEl = document.createElement('div');
      const code = (song.numbers && song.numbers[state.brandId]) || '';
      numEl.className =
        'song-number' +
        (!code ? ' missing' : code.length >= 6 ? ' digits-6' : '');
      numEl.textContent = code || '未設定';

      numWrap.appendChild(brandMini);
      numWrap.appendChild(numEl);

      mainBtn.appendChild(info);
      mainBtn.appendChild(numWrap);

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = 'fav-side-btn' + (song.favorite ? ' is-fav' : '');
      favBtn.setAttribute('aria-label', song.favorite ? '取消我的最愛' : '加入我的最愛');
      favBtn.textContent = song.favorite ? '★' : '☆';
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(song.id);
      });

      card.appendChild(mainBtn);
      card.appendChild(favBtn);
      el.songList.appendChild(card);
    });
  }

  function toggleFavorite(songId) {
    const song = state.songs.find((s) => s.id === songId);
    if (!song) return;
    song.favorite = !song.favorite;
    saveSongs();
    renderSongList();
    if (state.activeSongId === songId && !el.numberModal.classList.contains('hidden')) {
      renderNumberModalContent();
    }
    showToast(song.favorite ? `已加入我的最愛：${song.title}` : `已移出我的最愛：${song.title}`);
  }

  function createHighlightedFragment(text, query) {
    const frag = document.createDocumentFragment();
    const raw = String(text || '');
    const qClean = String(query || '').trim();
    if (!qClean) {
      frag.appendChild(document.createTextNode(raw));
      return frag;
    }
    const lower = raw.toLowerCase();
    const q = qClean.toLowerCase();
    let idx = 0;
    let matchIdx = lower.indexOf(q, idx);
    while (matchIdx !== -1) {
      if (matchIdx > idx) frag.appendChild(document.createTextNode(raw.slice(idx, matchIdx)));
      const mark = document.createElement('mark');
      mark.className = 'ac-mark';
      mark.textContent = raw.slice(matchIdx, matchIdx + q.length);
      frag.appendChild(mark);
      idx = matchIdx + q.length;
      matchIdx = lower.indexOf(q, idx);
    }
    if (idx < raw.length) frag.appendChild(document.createTextNode(raw.slice(idx)));
    return frag;
  }

  function hideAutocomplete() {
    el.autocompleteList.classList.add('hidden');
    el.autocompleteList.innerHTML = '';
  }

  function renderAutocomplete() {
    const q = state.query.trim();
    if (!normalizeQuery(q)) {
      hideAutocomplete();
      return;
    }
    const allMatches = getFilteredSongs(true);
    if (allMatches.length === 0) {
      hideAutocomplete();
      return;
    }
    const matches = allMatches.slice(0, 8);

    el.autocompleteList.innerHTML = '';
    const brand = getCurrentBrand();
    matches.forEach((song) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'autocomplete-item';
      btn.setAttribute('role', 'option');

      const main = document.createElement('div');
      main.className = 'ac-main';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'ac-title';
      titleDiv.appendChild(createHighlightedFragment((song.favorite ? '★ ' : '') + song.title, q));

      const subParts = [song.category, song.singer, song.note].filter(Boolean);
      const subDiv = document.createElement('div');
      subDiv.className = 'ac-sub';
      subDiv.appendChild(createHighlightedFragment(subParts.join(' · '), q));

      main.appendChild(titleDiv);
      main.appendChild(subDiv);

      const numDiv = document.createElement('div');
      numDiv.className = 'ac-num';
      const code = (song.numbers && song.numbers[state.brandId]) || '';
      numDiv.textContent = code ? `${brand.name} ${code}` : '未設定';

      btn.appendChild(main);
      btn.appendChild(numDiv);

      btn.addEventListener('click', () => {
        state.query = song.title;
        el.searchInput.value = song.title;
        el.clearSearchBtn.classList.remove('hidden');
        exitSearchMode();
        el.searchInput.blur();
        renderSongList();
        openNumberModal(song.id);
      });

      el.autocompleteList.appendChild(btn);
    });

    if (allMatches.length > matches.length) {
      const hint = document.createElement('div');
      hint.className = 'ac-more-hint';
      hint.textContent = `共找到 ${allMatches.length} 首，點此收起鍵盤看完整歌單`;
      hint.addEventListener('click', () => {
        exitSearchMode();
        el.searchInput.blur();
      });
      el.autocompleteList.appendChild(hint);
    }

    el.autocompleteList.classList.remove('hidden');
  }

  // Android 返回鍵支援：開啟彈窗時推入歷史紀錄
  function pushModalHistory(modalName) {
    try {
      if (!history.state || history.state.modal !== modalName) {
        history.pushState({ modal: modalName }, '');
      }
    } catch (e) {}
  }

  // 超大字全螢幕顯示歌號
  function openNumberModal(songId) {
    state.activeSongId = songId;
    renderNumberModalContent();
    el.numberModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pushModalHistory('number');
    requestWakeLock();
  }

  function closeNumberModal() {
    el.numberModal.classList.add('hidden');
    if (el.manageModal.classList.contains('hidden') && el.songFormModal.classList.contains('hidden')) {
      document.body.style.overflow = '';
    }
    releaseWakeLock();
  }

  function renderNumberModalContent() {
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song) return;

    const brand = getCurrentBrand();
    el.modalCategoryTag.textContent = song.category || '其他';
    el.modalSongTitle.textContent = song.title;
    el.modalSongSinger.textContent = song.singer ? `🎤 ${song.singer} · 看同歌手` : '';
    el.modalSongSinger.classList.toggle('hidden', !song.singer);
    el.modalSongNote.textContent = song.note || '';
    el.modalSongNote.classList.toggle('hidden', !song.note);

    el.giantBrandLabel.textContent = `${brand.name} 伴唱機歌號`;
    const code = (song.numbers && song.numbers[state.brandId]) || '';
    el.giantNumberValue.textContent = code || '尚未設定歌號';
    el.giantNumberValue.classList.toggle('missing', !code);
    el.giantNumberValue.classList.toggle('digits-6', code.length >= 6);
    el.quickFillNumberBtn.classList.toggle('hidden', Boolean(code));

    el.modalFavBtn.classList.toggle('is-fav', !!song.favorite);
    el.modalFavBtn.textContent = song.favorite ? '★ 已在我的最愛（點此取消）' : '☆ 加入我的最愛';

    el.modalBrandSwitcher.innerHTML = '';
    BRANDS.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-brand-btn' + (b.id === state.brandId ? ' active' : '');
      btn.textContent = b.id === state.brandId ? `✓ ${b.name}` : b.name;
      btn.addEventListener('click', () => {
        state.brandId = b.id;
        safeSet(STORAGE_KEYS.BRAND, b.id);
        applyBrandColor();
        renderBrandTabs();
        renderSongList();
        renderNumberModalContent();
      });
      el.modalBrandSwitcher.appendChild(btn);
    });
  }

  // 螢幕保持亮起
  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      el.wakeLockHint.classList.remove('hidden');
      state.wakeLock.addEventListener('release', () => {
        el.wakeLockHint.classList.add('hidden');
      });
    } catch (e) {
      el.wakeLockHint.classList.add('hidden');
    }
  }

  function releaseWakeLock() {
    if (state.wakeLock) {
      state.wakeLock.release().catch(() => {});
      state.wakeLock = null;
    }
    el.wakeLockHint.classList.add('hidden');
  }

  // 大字自訂確認彈窗
  function openConfirm(title, message, okLabel, onConfirm) {
    el.confirmTitle.textContent = title;
    el.confirmMessage.textContent = message;
    el.confirmOkBtn.textContent = okLabel || '確定';
    state.confirmCallback = onConfirm;
    el.confirmModal.classList.remove('hidden');
  }

  function closeConfirm() {
    el.confirmModal.classList.add('hidden');
    state.confirmCallback = null;
  }

  function syncQuickNoteTags() {
    if (!el.quickNoteTags) return;
    const val = el.inputNote.value || '';
    el.quickNoteTags.querySelectorAll('.note-tag-btn').forEach((btn) => {
      const tag = btn.getAttribute('data-tag') || '';
      btn.classList.toggle('active', Boolean(tag && val.includes(tag)));
    });
  }

  function toggleQuickNoteTag(tag) {
    const parts = (el.inputNote.value || '')
      .split(/[・、,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = parts.indexOf(tag);
    if (idx !== -1) parts.splice(idx, 1);
    else parts.push(tag);
    el.inputNote.value = parts.join('・');
    syncQuickNoteTags();
  }

  // 新增 / 編輯歌曲視窗
  function openSongForm(songId, focusBrandId) {
    el.manageModal.classList.add('hidden');
    const song = songId ? state.songs.find((s) => s.id === songId) : null;

    const validCats = ['台語', '國語', '民歌', '日語', '英語', '外語'];

    if (song) {
      el.songFormTitle.textContent = '✏️ 修改歌曲與歌號';
      el.editSongId.value = song.id;
      el.inputTitle.value = song.title || '';
      el.inputSinger.value = song.singer || '';
      el.inputCategory.value = validCats.includes(song.category) ? song.category : '台語';
      el.inputFavorite.checked = !!song.favorite;
      el.inputNote.value = song.note || '';
      BRANDS.forEach((b) => {
        const input = document.getElementById('num_' + b.id);
        if (input) input.value = (song.numbers && song.numbers[b.id]) || '';
      });
      el.deleteSongWrap.classList.remove('hidden');
    } else {
      el.songFormTitle.textContent = '＋ 新增歌曲';
      el.editSongId.value = '';
      el.songForm.reset();
      el.inputCategory.value = validCats.includes(state.category) ? state.category : '台語';
      // 若正在「★ 最愛」分頁按新增，預設勾選最愛以免存完看不到
      el.inputFavorite.checked = state.category === 'fav';
      el.deleteSongWrap.classList.add('hidden');
    }

    syncQuickNoteTags();
    el.songFormModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pushModalHistory('form');

    if (focusBrandId) {
      const numEl = document.getElementById('num_' + focusBrandId);
      if (numEl) setTimeout(() => numEl.focus(), 120);
    }
  }

  function closeSongForm() {
    el.songFormModal.classList.add('hidden');
    if (el.numberModal.classList.contains('hidden')) {
      document.body.style.overflow = '';
    }
  }

  function handleSaveSong(e) {
    e.preventDefault();
    const title = el.inputTitle.value.trim();
    if (!title) {
      showToast('請輸入歌名');
      return;
    }

    const numbers = {};
    BRANDS.forEach((b) => {
      const input = document.getElementById('num_' + b.id);
      numbers[b.id] = normalizeNumber(input ? input.value : '');
    });

    const editId = el.editSongId.value;
    const category = el.inputCategory.value;
    const favorite = el.inputFavorite.checked;

    if (editId) {
      const idx = state.songs.findIndex((s) => s.id === editId);
      if (idx !== -1) {
        state.songs[idx] = {
          ...state.songs[idx],
          title,
          singer: el.inputSinger.value.trim(),
          category,
          favorite,
          note: el.inputNote.value.trim(),
          numbers
        };
      }
      showToast(`已更新：${title}`);
    } else {
      const newSong = {
        id: 'song-' + Date.now(),
        title,
        singer: el.inputSinger.value.trim(),
        category,
        favorite,
        note: el.inputNote.value.trim(),
        numbers
      };
      state.songs.unshift(newSong);
      // 若篩選條件會隱藏剛新增的歌，自動切到「全部」讓長輩立刻看到
      if ((state.category === 'fav' && !favorite) || (state.category !== 'all' && state.category !== 'fav' && state.category !== category)) {
        state.category = 'all';
        renderCategoryTabs();
      }
      showToast(`已新增：${title}`);
    }

    saveSongs();
    renderSongList();
    if (!el.numberModal.classList.contains('hidden') && state.activeSongId === editId) {
      renderNumberModalContent();
    }
    closeSongForm();
  }

  function handleDeleteSong() {
    const editId = el.editSongId.value;
    const song = state.songs.find((s) => s.id === editId);
    if (!song) return;
    openConfirm(
      '確定刪除這首歌？',
      `刪除後「${song.title}」會從手機裡移除。`,
      '確定刪除',
      () => {
        state.songs = state.songs.filter((s) => s.id !== editId);
        saveSongs();
        renderSongList();
        closeSongForm();
        closeNumberModal();
        showToast(`已刪除：${song.title}`);
      }
    );
  }

  // 匯出檔案
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function exportJson() {
    downloadFile('我的點歌本備份.json', JSON.stringify(state.songs, null, 2), 'application/json;charset=utf-8');
    showToast('已下載備份檔');
  }

  function escapeCsv(val) {
    const s = String(val == null ? '' : val);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    const headers = ['歌名', '歌手', '分類', '我的最愛', '音圓', '金嗓', '備註'];
    const rows = state.songs.map((s) => [
      s.title,
      s.singer,
      s.category,
      s.favorite ? '是' : '否',
      (s.numbers && s.numbers.inyuan) || '',
      (s.numbers && s.numbers.jinsang) || '',
      s.note || ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
    downloadFile('我的點歌本.csv', csv, 'text/csv;charset=utf-8');
    showToast('已下載 Excel(CSV) 歌單');
  }

  // RFC-4180 安全 CSV 解析（支援儲存格內換行與引號）
  function parseCsv(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"' && clean[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cur.trim());
        cur = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        row.push(cur.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
    row.push(cur.trim());
    if (row.some((c) => c !== '')) rows.push(row);

    const songs = [];
    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      if (!cols[0]) continue;
      songs.push({
        id: 'import-' + Date.now() + '-' + i,
        title: cols[0],
        singer: cols[1] || '',
        category: cols[2] || '台語',
        favorite: cols[3] === '是' || cols[3] === 'true' || cols[3] === '1',
        numbers: {
          inyuan: normalizeNumber(cols[4] || ''),
          jinsang: normalizeNumber(cols[5] || '')
        },
        note: cols[6] || ''
      });
    }
    return songs;
  }

  // 好讀版 LINE 歌單格式（保證每首歌一定有 | 且所有分類都能無損來回同步）
  function formatSongsForLine(songs) {
    const knownOrder = ['台語', '國語', '民歌', '日語', '英語', '外語'];
    const extraCats = Array.from(
      new Set(songs.map((s) => s.category || '其他').filter((c) => !knownOrder.includes(c)))
    );
    const catList = [...knownOrder, ...extraCats];
    const lines = [`🎤 我的點歌本（共 ${songs.length} 首）`];

    catList.forEach((cat) => {
      const items = songs.filter((s) => (s.category || '其他') === cat);
      if (items.length === 0) return;
      lines.push('', `【${cat}】`);
      items.forEach((s) => {
        const star = s.favorite ? '★ ' : '';
        const iy = (s.numbers && s.numbers.inyuan) || '';
        const js = (s.numbers && s.numbers.jinsang) || '';
        let numPart = '待查';
        if (iy && js) numPart = `${iy} / 金${js}`;
        else if (iy) numPart = iy;
        else if (js) numPart = `金${js}`;
        const cols = [`${star}${s.title}`, numPart];
        if (s.singer || s.note) cols.push(s.singer || '');
        if (s.note) cols.push(s.note);
        lines.push(cols.join(' | '));
      });
    });
    return lines.join('\n');
  }

  function parseLineText(text) {
    const knownCats = ['台語', '國語', '民歌', '日語', '英語', '外語'];
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    let currentCategory = '台語';
    const songs = [];

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line || line.startsWith('🎤') || line.startsWith('格式：')) return;
      if (/^【(.+)】$/.test(line)) {
        const cat = line.slice(1, -1).trim();
        if (cat) currentCategory = cat;
        return;
      }
      if (!line.includes('|') && !line.includes('｜')) return;
      const parts = line.split(/[|｜]/).map((p) => p.trim());
      if (!parts[0]) return;

      let title = parts[0];
      let favorite = false;
      if (title.startsWith('★')) {
        favorite = true;
        title = title.replace(/^★\s*/, '').trim();
      }
      if (!title) return;

      const numRaw = parts[1] || '';
      let inyuan = '';
      let jinsang = '';
      if (numRaw && numRaw !== '待查' && numRaw !== '未設定') {
        numRaw.split('/').forEach((seg) => {
          const t = seg.trim();
          if (!t || t === '待查' || t === '未設定') return;
          if (/^金/.test(t)) {
            jinsang = normalizeNumber(t.replace(/^金嗓?[:：\s]*/, ''));
          } else {
            inyuan = normalizeNumber(t.replace(/^音圓?[:：\s]*/, ''));
          }
        });
      }

      let category = currentCategory;
      let singer = '';
      let note = '';
      if (knownCats.includes(parts[2])) {
        category = parts[2];
        singer = parts[3] || '';
        note = parts[4] || '';
      } else {
        singer = parts[2] || '';
        note = parts[3] || '';
      }

      songs.push({
        id: 'line-' + Date.now() + '-' + idx,
        title,
        singer,
        category,
        favorite,
        note,
        numbers: { inyuan, jinsang }
      });
    });
    return songs;
  }

  function parseImportedContent(text, filenameHint) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return { error: '請先貼上歌單文字，再按匯入' };

    const lowerName = String(filenameHint || '').toLowerCase();
    let parsed = null;

    if (lowerName.endsWith('.json') || trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) parsed = arr.map((s, i) => sanitizeSong(s, i)).filter(Boolean);
      } catch (e) {
        return { error: 'JSON 備份檔格式不正確' };
      }
    } else if (lowerName.endsWith('.csv') || /^(\uFEFF)?歌名\s*,/.test(trimmed)) {
      parsed = parseCsv(trimmed).map((s, i) => sanitizeSong(s, i)).filter(Boolean);
    } else if (trimmed.includes('|') || trimmed.includes('｜')) {
      parsed = parseLineText(trimmed).map((s, i) => sanitizeSong(s, i)).filter(Boolean);
    } else {
      parsed = parseCsv(trimmed).map((s, i) => sanitizeSong(s, i)).filter(Boolean);
    }

    if (!parsed || parsed.length === 0) {
      return { error: '無法辨識歌單，請用「歌名 | 歌號」格式或完整備份檔' };
    }
    return { songs: parsed };
  }

  function applyImportedSongs(incomingSongs, mode) {
    if (mode === 'merge') {
      const existingByKey = new Map(
        state.songs.map((s) => [`${s.title}__${s.category}`, s])
      );
      let added = 0;
      let updated = 0;
      incomingSongs.forEach((inc) => {
        const key = `${inc.title}__${inc.category}`;
        const cur = existingByKey.get(key);
        if (cur) {
          if (inc.numbers.inyuan) cur.numbers.inyuan = inc.numbers.inyuan;
          if (inc.numbers.jinsang) cur.numbers.jinsang = inc.numbers.jinsang;
          if (inc.singer) cur.singer = inc.singer;
          if (inc.note) cur.note = inc.note;
          if (inc.favorite) cur.favorite = true;
          updated++;
        } else {
          state.songs.push(inc);
          existingByKey.set(key, inc);
          added++;
        }
      });
      saveSongs();
      renderSongList();
      showToast(`已合併完成：新增 ${added} 首、更新 ${updated} 首`);
    } else {
      state.songs = incomingSongs;
      saveSongs();
      renderSongList();
      showToast(`已覆蓋並匯入 ${incomingSongs.length} 首歌曲`);
    }

    el.pasteImportWrap.classList.add('hidden');
    el.pasteImportArea.value = '';
    el.manageModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function handlePasteImport(mode) {
    const res = parseImportedContent(el.pasteImportArea.value, '');
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (mode === 'replace') {
      openConfirm(
        '確定全部覆蓋？',
        `即將用這份 ${res.songs.length} 首歌單，覆蓋目前手機裡的 ${state.songs.length} 首歌。`,
        '確定覆蓋',
        () => applyImportedSongs(res.songs, 'replace')
      );
    } else {
      applyImportedSongs(res.songs, 'merge');
    }
  }

  // 離線狀態與 LINE 內建瀏覽器偵測
  function updateOnlineStatus() {
    if (!navigator.onLine) {
      el.offlineBadgeText.textContent = '離線模式中';
      return;
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      el.offlineBadgeText.textContent = '已可離線使用';
    } else {
      el.offlineBadgeText.textContent = '可離線使用';
    }
  }

  function detectLineInAppBrowser() {
    if (/\bLine\//i.test(navigator.userAgent || '')) {
      el.lineBrowserBanner.classList.remove('hidden');
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2600);
  }

  function updateAutocompleteMaxHeight() {
    if (el.autocompleteList.classList.contains('hidden')) return;
    const vv = window.visualViewport;
    const viewH = vv ? vv.height : window.innerHeight;
    const rect = el.searchInput.getBoundingClientRect();
    const avail = Math.max(150, Math.floor(viewH - rect.bottom - 18));
    el.autocompleteList.style.maxHeight = Math.min(380, avail) + 'px';
  }

  function enterSearchMode() {
    document.body.classList.add('searching-mode');
    el.doneSearchBtn.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
    setTimeout(updateAutocompleteMaxHeight, 80);
  }

  function exitSearchMode() {
    document.body.classList.remove('searching-mode');
    el.doneSearchBtn.classList.add('hidden');
    hideAutocomplete();
  }

  function bindEvents() {
    el.quickAddBtn.addEventListener('click', () => openSongForm(null));

    el.fontToggleBtn.addEventListener('click', () => {
      state.font = state.font === 'large' ? 'xlarge' : 'large';
      safeSet(STORAGE_KEYS.FONT, state.font);
      applyFontSize();
      showToast(state.font === 'xlarge' ? '已切換為「超大字」' : '已切換為「大字」');
    });

    el.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      el.clearSearchBtn.classList.toggle('hidden', !state.query);
      renderSongList();
      renderAutocomplete();
      updateAutocompleteMaxHeight();
    });

    el.searchInput.addEventListener('focus', () => {
      enterSearchMode();
      if (state.query.trim()) {
        renderAutocomplete();
        updateAutocompleteMaxHeight();
      }
    });

    el.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        exitSearchMode();
        el.searchInput.blur();
      }
    });

    el.doneSearchBtn.addEventListener('click', () => {
      exitSearchMode();
      el.searchInput.blur();
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-section')) {
        exitSearchMode();
      }
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', updateAutocompleteMaxHeight);
    }

    el.clearSearchBtn.addEventListener('click', () => {
      state.query = '';
      el.searchInput.value = '';
      el.clearSearchBtn.classList.add('hidden');
      exitSearchMode();
      el.searchInput.blur();
      renderSongList();
    });

    el.resetFilterBtn.addEventListener('click', () => {
      state.query = '';
      state.category = 'all';
      el.searchInput.value = '';
      el.clearSearchBtn.classList.add('hidden');
      exitSearchMode();
      renderCategoryTabs();
      renderSongList();
    });

    if (el.quickNoteTags) {
      el.quickNoteTags.addEventListener('click', (e) => {
        const btn = e.target.closest('.note-tag-btn');
        if (!btn) return;
        toggleQuickNoteTag(btn.getAttribute('data-tag') || '');
      });
    }
    el.inputNote.addEventListener('input', syncQuickNoteTags);

    // 超大字視窗事件
    el.closeNumberModalBtn.addEventListener('click', closeNumberModal);
    el.numberModal.addEventListener('click', (e) => {
      if (e.target === el.numberModal) closeNumberModal();
    });
    el.modalFavBtn.addEventListener('click', () => {
      if (state.activeSongId) toggleFavorite(state.activeSongId);
    });
    el.modalEditBtn.addEventListener('click', () => {
      if (state.activeSongId) openSongForm(state.activeSongId);
    });
    el.quickFillNumberBtn.addEventListener('click', () => {
      if (state.activeSongId) openSongForm(state.activeSongId, state.brandId);
    });
    el.modalSongSinger.addEventListener('click', () => {
      const song = state.songs.find((s) => s.id === state.activeSongId);
      if (!song || !song.singer) return;
      const primarySinger = song.singer.split(/[・、,/／]/)[0].trim();
      closeNumberModal();
      state.query = primarySinger;
      el.searchInput.value = primarySinger;
      el.clearSearchBtn.classList.remove('hidden');
      exitSearchMode();
      renderSongList();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`已顯示「${primarySinger}」的歌曲`);
    });

    // 管理視窗事件
    el.openManageBtn.addEventListener('click', () => {
      el.copyFallbackWrap.classList.add('hidden');
      el.manageModal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      pushModalHistory('manage');
    });
    el.closeManageModalBtn.addEventListener('click', () => {
      el.manageModal.classList.add('hidden');
      document.body.style.overflow = '';
    });
    el.manageModal.addEventListener('click', (e) => {
      if (e.target === el.manageModal) {
        el.manageModal.classList.add('hidden');
        document.body.style.overflow = '';
      }
    });

    el.openAddSongBtn.addEventListener('click', () => openSongForm(null));
    el.exportJsonBtn.addEventListener('click', exportJson);
    el.exportCsvBtn.addEventListener('click', exportCsv);

    el.importFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = parseImportedContent(String(reader.result || ''), file.name);
        if (res.error) {
          showToast(res.error);
          return;
        }
        openConfirm(
          `匯入 ${res.songs.length} 首歌曲`,
          '將合併加入現有歌單（保留您的我的最愛並補上新歌號）。確定繼續嗎？',
          '確定合併匯入',
          () => applyImportedSongs(res.songs, 'merge')
        );
      };
      reader.readAsText(file, 'UTF-8');
      e.target.value = '';
    });

    el.copyBackupTextBtn.addEventListener('click', async () => {
      const text = formatSongsForLine(state.songs);
      try {
        await navigator.clipboard.writeText(text);
        el.copyFallbackWrap.classList.add('hidden');
        showToast('已複製歌單文字，可貼到訊息或記事本！');
      } catch (e) {
        el.pasteImportWrap.classList.add('hidden');
        el.copyFallbackWrap.classList.remove('hidden');
        el.copyFallbackArea.value = text;
        el.copyFallbackArea.focus();
        el.copyFallbackArea.setSelectionRange(0, text.length);
        el.copyFallbackWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        showToast('請長按上方文字框全選複製');
      }
    });

    el.togglePasteBoxBtn.addEventListener('click', () => {
      el.copyFallbackWrap.classList.add('hidden');
      const willShow = el.pasteImportWrap.classList.contains('hidden');
      el.pasteImportWrap.classList.toggle('hidden');
      if (willShow) {
        setTimeout(() => {
          el.pasteImportWrap.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }, 60);
      }
    });

    el.mergePasteImportBtn.addEventListener('click', () => handlePasteImport('merge'));
    el.replacePasteImportBtn.addEventListener('click', () => handlePasteImport('replace'));

    el.resetDefaultBtn.addEventListener('click', () => {
      openConfirm(
        '確定還原成內建歌單？',
        '將還原成最初內建的 95 首歌單，您自行新增或修改的資料會被覆蓋。',
        '確定還原',
        () => {
          state.songs = cloneDefaultSongs();
          safeSet(STORAGE_KEYS.DATA_VER, String(CURRENT_DATA_VER));
          saveSongs();
          renderSongList();
          el.manageModal.classList.add('hidden');
          document.body.style.overflow = '';
          showToast('已還原成內建 95 首歌單');
        }
      );
    });

    // 表單與確認彈窗事件
    el.closeSongFormBtn.addEventListener('click', closeSongForm);
    el.songFormModal.addEventListener('click', (e) => {
      if (e.target === el.songFormModal) closeSongForm();
    });
    el.songForm.addEventListener('submit', handleSaveSong);
    el.deleteSongBtn.addEventListener('click', handleDeleteSong);

    el.confirmCancelBtn.addEventListener('click', closeConfirm);
    el.confirmModal.addEventListener('click', (e) => {
      if (e.target === el.confirmModal) closeConfirm();
    });
    el.confirmOkBtn.addEventListener('click', () => {
      const cb = state.confirmCallback;
      closeConfirm();
      if (typeof cb === 'function') cb();
    });

    // Android 返回鍵關閉彈窗
    window.addEventListener('popstate', () => {
      if (!el.confirmModal.classList.contains('hidden')) {
        closeConfirm();
      } else if (!el.songFormModal.classList.contains('hidden')) {
        closeSongForm();
      } else if (!el.manageModal.classList.contains('hidden')) {
        el.manageModal.classList.add('hidden');
        document.body.style.overflow = '';
      } else if (!el.numberModal.classList.contains('hidden')) {
        closeNumberModal();
      }
    });

    // 切回 App 時重新恢復螢幕常亮
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !el.numberModal.classList.contains('hidden')) {
        requestWakeLock();
      }
    });

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
  }

  function registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => updateOnlineStatus())
        .catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        updateOnlineStatus();
      });
    }
  }

  function requestPersistentStorage() {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  }

  function init() {
    loadState();
    applyBrandColor();
    applyFontSize();
    renderBrandTabs();
    renderCategoryTabs();
    renderSongList();
    detectLineInAppBrowser();
    updateOnlineStatus();
    bindEvents();
    registerServiceWorker();
    requestPersistentStorage();
  }

  init();
})();
