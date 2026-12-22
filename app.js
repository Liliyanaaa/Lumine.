const ANILIST_URL = 'https://graphql.anilist.co';
const MANGADEX_URL = 'https://api.mangadex.org';
const OTAKUDESU_URLS = [
  'https://otakudesu-anime-api.vercel.app',
  'https://nya-otakudesu.vercel.app',
];
const PAGE_SIZE = 20;

const state = {
  format: 'anime',
  animeStatus: 'ongoing',
  navigationPage: 'discover',
  page: 1,
  search: '',
  genre: 'all',
  sort: 'TRENDING_DESC',
  savedOnly: false,
  items: [],
  saved: readSaved(),
  activeItem: null,
  featuredItem: null,
  requestId: 0,
  total: 0,
  hasNext: false,
  detailRequestId: 0,
};

const elements = {
  results: document.querySelector('#results'),
  resultsLabel: document.querySelector('#results-label'),
  resultsCount: document.querySelector('#results-count'),
  empty: document.querySelector('#empty-state'),
  error: document.querySelector('#error-state'),
  search: document.querySelector('#search-input'),
  clearSearch: document.querySelector('#clear-search'),
  genres: document.querySelector('#genre-filters'),
  sort: document.querySelector('#sort-select'),
  sortControl: document.querySelector('#sort-select').closest('.sort-control'),
  animeStatus: document.querySelector('#anime-status'),
  animeStatusControl: document.querySelector('#anime-status-control'),
  previous: document.querySelector('#prev-page'),
  next: document.querySelector('#next-page'),
  pageLabel: document.querySelector('#page-label'),
  featureArt: document.querySelector('#feature-art'),
  featureKicker: document.querySelector('#feature-kicker'),
  featureTitle: document.querySelector('#feature-title'),
  featureMeta: document.querySelector('#feature-meta'),
  featureOpen: document.querySelector('#feature-open'),
  dialog: document.querySelector('#detail-dialog'),
};

function readSaved() {
  try {
    const stored = JSON.parse(localStorage.getItem('lumine-saved') || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function persistSaved() {
  localStorage.setItem('lumine-saved', JSON.stringify(state.saved));
  document.querySelector('.saved-count').textContent = state.saved.length;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function plainText(value = '') {
  return new DOMParser().parseFromString(value, 'text/html').body.textContent || '';
}

function currentTitle(item) {
  return item.title?.english || item.title?.romaji || item.title?.native || item.title || 'Tanpa judul';
}

function isSaved(item) {
  return state.saved.some((saved) => saved.id === item.id);
}

function savedItems() {
  return [...state.saved].sort((a, b) => currentTitle(a).localeCompare(currentTitle(b)));
}

function typeLabel(item) {
  if (state.format === 'manhwa') return item.format || 'MANGA';
  return item.format || (state.format === 'donghua' ? 'DONGHUA' : 'ANIME');
}

function itemMeta(item) {
  const parts = [];
  if (item.seasonYear || item.year) parts.push(item.seasonYear || item.year);
  if (item.episodes) parts.push(`${item.episodes} episode`);
  if (item.chapters) parts.push(`${item.chapters} chapter`);
  if (item.status) parts.push(item.status.replaceAll('_', ' ').toLowerCase());
  return parts.join(' · ') || typeLabel(item);
}

function graphqlQuery() {
  return `query ($page: Int, $perPage: Int, $search: String, $sort: [MediaSort], $country: CountryCode, $type: MediaType) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { currentPage hasNextPage total }
      media(type: $type, countryOfOrigin: $country, search: $search, sort: $sort, isAdult: false) {
        id title { romaji english native } coverImage { large } bannerImage description
        averageScore episodes chapters status seasonYear genres format siteUrl trailer { id site thumbnail }
        externalLinks { site url type }
      }
    }
  }`;
}

function animeFromOtakudesu(entry, status) {
  const endpoint = String(entry.endpoint || '');
  const title = entry.title?.trim() || 'Tanpa judul';
  const genres = Array.isArray(entry.genres)
    ? entry.genres.map((genre) => typeof genre === 'string' ? genre.trim() : '').filter(Boolean)
    : [];
  const episodes = Number.parseInt(entry.total_episode || entry.episode, 10);
  return {
    id: `otakudesu:${endpoint}`,
    endpoint,
    source: 'otakudesu',
    title: { english: title },
    coverImage: { large: entry.thumb || '' },
    bannerImage: entry.thumb || '',
    description: entry.sinopsis || '',
    averageScore: null,
    episodes: Number.isFinite(episodes) ? episodes : null,
    status: status === 'ongoing' ? 'RELEASING' : 'FINISHED',
    seasonYear: null,
    genres,
    format: 'ANIME',
    siteUrl: '',
    externalLinks: [],
    trailer: null,
    updatedOn: entry.updated_on || '',
    updatedDay: entry.updated_day || '',
    rating: entry.rating || entry.score || '',
  };
}

async function fetchOtakudesu() {
  const path = state.search
    ? `/api/v1/search/${encodeURIComponent(state.search)}`
    : `/api/v1/${state.animeStatus}/${state.page}`;
  const payload = await fetchOtakudesuApi(path);
  const entries = state.search ? payload.search : payload[state.animeStatus];
  if (!Array.isArray(entries)) throw new Error('Otakudesu API returned an unexpected catalog response');
  const items = entries.map((entry) => {
    const status = state.search
      ? String(entry.status || '').toLowerCase().includes('ongoing') ? 'ongoing' : 'completed'
      : state.animeStatus;
    return animeFromOtakudesu(entry, status);
  });
  return { items, hasNext: !state.search && items.length > 0, total: items.length };
}

async function fetchOtakudesuApi(path) {
  let lastError;
  for (const baseUrl of OTAKUDESU_URLS) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`Otakudesu API returned ${response.status}`);
      const payload = await response.json();
      if (payload.status === false) throw new Error(payload.message || 'Otakudesu API request failed');
      return payload;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error('Semua host katalog anime sedang tidak tersedia.', { cause: lastError });
}

async function fetchAnilist() {
  const variables = {
    page: state.page,
    perPage: PAGE_SIZE,
    search: state.search || undefined,
    sort: [state.sort],
    country: state.format === 'manhwa' ? 'KR' : state.format === 'donghua' ? 'CN' : 'JP',
    type: state.format === 'manhwa' ? 'MANGA' : 'ANIME',
  };
  const response = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: graphqlQuery(), variables }),
  });
  if (!response.ok) throw new Error(`AniList returned ${response.status}`);
  const payload = await response.json();
  if (payload.errors?.length) throw new Error(payload.errors[0].message || 'AniList request failed');
  const page = payload.data.Page;
  return { items: page.media.map(normalizeAniList), hasNext: page.pageInfo.hasNextPage, total: page.pageInfo.total };
}

async function fetchManhwa() {
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String((state.page - 1) * PAGE_SIZE),
    'originalLanguage[]': 'ko',
    'contentRating[]': 'safe',
    'includes[]': 'cover_art',
  });
  if (state.sort === 'START_DATE_DESC') params.set('order[latestUploadedChapter]', 'desc');
  else params.set('order[followedCount]', 'desc');
  if (state.search) params.set('title', state.search);
  const response = await fetch(`${MANGADEX_URL}/manga?${params}`);
  if (!response.ok) throw new Error(`MangaDex returned ${response.status}`);
  const payload = await response.json();
  const items = payload.data.map((manga) => {
    const cover = manga.relationships.find((relation) => relation.type === 'cover_art');
    const title = manga.attributes.title.en || Object.values(manga.attributes.title)[0] || 'Tanpa judul';
    const coverUrl = cover?.attributes?.fileName
      ? `https://uploads.mangadex.org/covers/${manga.id}/${cover.attributes.fileName}.256.jpg`
      : '';
    return {
      id: manga.id,
      title: { english: title, romaji: title },
      coverImage: { large: coverUrl },
      description: manga.attributes.description.en || Object.values(manga.attributes.description)[0] || '',
      trailer: null,
      externalLinks: [],
      averageScore: null,
      chapters: manga.attributes.lastChapter ? Number(manga.attributes.lastChapter) : null,
      status: manga.attributes.status,
      seasonYear: manga.attributes.year,
      genres: manga.attributes.tags.map((tag) => tag.attributes.name.en).filter(Boolean),
      format: 'MANHWA',
      siteUrl: `https://mangadex.org/title/${manga.id}`,
    };
  });
  return { items, hasNext: (state.page * PAGE_SIZE) < payload.total, total: payload.total };
}

function normalizeAniList(item) {
  return {
    ...item,
    coverImage: item.coverImage || {},
    genres: item.genres || [],
  };
}

async function loadResults() {
  const requestId = ++state.requestId;
  setLoading();
  elements.error.hidden = true;
  elements.empty.hidden = true;
  elements.results.hidden = false;
  try {
    const usesOtakudesu = state.format === 'anime';
    const result = usesOtakudesu
      ? await fetchOtakudesu()
      : state.format === 'manhwa' ? await fetchManhwa() : await fetchAnilist();
    if (requestId !== state.requestId) return;
    state.items = result.items;
    state.total = result.total;
    state.hasNext = result.hasNext;
    if (state.savedOnly) {
      const fetchedIds = new Set(result.items.map((item) => item.id));
      const cached = state.saved.filter((item) => !fetchedIds.has(item.id));
      state.items = [...result.items, ...cached];
    }
    elements.animeStatusControl.hidden = !usesOtakudesu || Boolean(state.search) || state.navigationPage === 'watch-donghua';
    elements.sortControl.hidden = usesOtakudesu;
    renderGenres();
    renderResults(result);
    if (!state.savedOnly && state.page === 1 && !state.search && result.items[0]) {
      updateFeature(result.items[0]);
    }
  } catch (error) {
    if (requestId !== state.requestId) return;
    elements.results.innerHTML = '';
    elements.results.setAttribute('aria-busy', 'false');
    elements.results.hidden = true;
    elements.error.hidden = false;
    elements.resultsCount.textContent = '';
    elements.animeStatusControl.hidden = true;
    elements.sortControl.hidden = false;
    console.error('Unable to load catalog:', error);
  }
}

function setLoading() {
  elements.results.hidden = false;
  elements.results.setAttribute('aria-busy', 'true');
  elements.results.innerHTML = '<div class="loading-row"><span class="loading-dot"></span> Mencari cerita untukmu...</div>';
}

function renderGenres() {
  const genres = [...new Set(state.items.flatMap((item) => item.genres || []))].slice(0, 7);
  if (state.genre !== 'all' && !genres.includes(state.genre)) state.genre = 'all';
  elements.genres.innerHTML = `<button class="genre-chip ${state.genre === 'all' ? 'is-active' : ''}" type="button" data-genre="all">Semua</button>`
    + genres.map((genre) => `<button class="genre-chip ${state.genre === genre ? 'is-active' : ''}" type="button" data-genre="${escapeHtml(genre)}">${escapeHtml(genre)}</button>`).join('');
}

function renderResults(result) {
  const filtered = state.items.filter((item) => {
    if (state.savedOnly && !isSaved(item)) return false;
    return state.genre === 'all' || (item.genres || []).includes(state.genre);
  });
  elements.results.setAttribute('aria-busy', 'false');
  const pageLabels = { 'watch-anime': 'PILIHAN ANIME', 'watch-donghua': 'PILIHAN DONGHUA' };
  elements.resultsLabel.textContent = state.savedOnly ? 'CERITA TERSIMPAN'
    : state.search ? 'HASIL PENCARIAN' : pageLabels[state.navigationPage] || 'CERITA PILIHAN';
  elements.resultsCount.textContent = state.savedOnly ? `${filtered.length} TERSIMPAN`
    : state.format === 'anime' ? `${result.total} JUDUL DI HALAMAN INI`
      : `${result.total.toLocaleString('id-ID')} JUDUL`;
  elements.pageLabel.textContent = `HALAMAN ${String(state.page).padStart(2, '0')}`;
  elements.previous.disabled = state.page <= 1;
  elements.next.disabled = state.savedOnly || !result.hasNext;
  elements.empty.hidden = filtered.length > 0;
  elements.results.hidden = filtered.length === 0;
  elements.results.innerHTML = filtered.map((item, index) => {
    const title = currentTitle(item);
    const subtitle = item.updatedDay || item.updatedOn
      ? [item.updatedDay, item.updatedOn].filter(Boolean).join(' · ')
      : item.title?.native && item.title.native !== title ? item.title.native : item.genres?.slice(0, 3).join(' · ');
    const score = item.averageScore ? `<span class="row-score"><strong>${(item.averageScore / 10).toFixed(1)}</strong> / 10</span>` : '<span class="row-score">—</span>';
    return `<article class="result-row">
      <span class="row-number">${String((state.page - 1) * PAGE_SIZE + index + 1).padStart(2, '0')}</span>
      <img class="row-cover" src="${escapeHtml(item.coverImage?.large || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="row-main"><button class="row-title" type="button" data-open="${escapeHtml(item.id)}">${escapeHtml(title)}</button><span class="row-subtitle">${escapeHtml(subtitle || 'Cerita pilihan Lumine')}</span></div>
      <span class="row-format">${escapeHtml(item.updatedDay || typeLabel(item))}</span>${score}
      <span class="row-actions"><button class="save-button ${isSaved(item) ? 'is-saved' : ''}" type="button" data-save="${escapeHtml(item.id)}" aria-label="${isSaved(item) ? 'Hapus dari tersimpan' : 'Simpan cerita'}" aria-pressed="${isSaved(item)}">${isSaved(item) ? '★' : '☆'}</button><button class="row-open" type="button" data-open="${escapeHtml(item.id)}" aria-label="Lihat ${escapeHtml(title)}">↗</button></span>
    </article>`;
  }).join('');
}

function updateFeature(item) {
  state.featuredItem = item;
  const title = currentTitle(item);
  const image = item.bannerImage || item.coverImage?.large;
  elements.featureTitle.textContent = title;
  elements.featureTitle.style.fontSize = title.length > 24 ? 'clamp(27px, 3.2vw, 42px)' : '';
  elements.featureKicker.textContent = `${typeLabel(item)} · PILIHAN HARI INI`;
  elements.featureMeta.textContent = itemMeta(item);
  if (image) elements.featureArt.style.backgroundImage = `url("${image}")`;
  elements.featureOpen.disabled = false;
  elements.featureOpen.dataset.itemId = item.id;
  elements.featureOpen.dataset.featureTitle = title;
}

function findItem(id) {
  return state.items.find((item) => String(item.id) === String(id))
    || state.saved.find((item) => String(item.id) === String(id));
}

async function openDetails(item) {
  if (!item) return;
  state.activeItem = item;
  const detailRequestId = ++state.detailRequestId;
  document.querySelector('#detail-title').textContent = currentTitle(item);
  document.querySelector('#detail-kicker').textContent = `${typeLabel(item)} · ${item.status?.replaceAll('_', ' ') || 'INFORMASI CERITA'}`;
  document.querySelector('#detail-meta').textContent = `${itemMeta(item)}${item.averageScore ? ` · Rating ${(item.averageScore / 10).toFixed(1)}/10` : ''}`;
  document.querySelector('#detail-description').textContent = plainText(item.description || 'Deskripsi untuk cerita ini belum tersedia.');
  document.querySelector('#detail-genres').innerHTML = (item.genres || []).map((genre) => `<span>${escapeHtml(genre)}</span>`).join('');
  const image = item.bannerImage || item.coverImage?.large;
  document.querySelector('#detail-art').style.backgroundImage = image ? `url("${image}")` : '';
  const trailerSection = document.querySelector('#trailer-section');
  const trailerPreview = document.querySelector('#trailer-play');
  const trailerFrame = document.querySelector('#trailer-frame');
  const trailerImage = document.querySelector('#trailer-thumbnail');
  const trailerSearch = document.querySelector('#trailer-search');
  const trailerUnavailable = document.querySelector('#trailer-unavailable');
  trailerSection.hidden = false;
  trailerPreview.hidden = true;
  trailerFrame.hidden = true;
  trailerFrame.src = 'about:blank';
  trailerSearch.hidden = false;
  trailerUnavailable.hidden = true;
  trailerSearch.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${currentTitle(item)} trailer`)}`;
  const trailer = item.trailer;
  if (trailer?.id && trailer.site?.toLowerCase() === 'youtube') {
    trailerImage.src = trailer.thumbnail || image || '';
    trailerPreview.hidden = false;
    trailerSearch.textContent = 'Buka YouTube ↗';
  } else {
    trailerUnavailable.hidden = false;
    trailerSearch.textContent = 'Cari video ↗';
  }
  const sourceLink = document.querySelector('#detail-link');
  sourceLink.hidden = !item.siteUrl;
  if (item.siteUrl) sourceLink.href = item.siteUrl;
  const streamingLinks = (item.externalLinks || []).filter((link) => {
    try {
      return link.type === 'STREAMING' && new URL(link.url).protocol === 'https:';
    } catch {
      return false;
    }
  });
  document.querySelector('#streaming-section').hidden = streamingLinks.length === 0;
  document.querySelector('#streaming-links').innerHTML = streamingLinks.map((link) =>
    `<a class="stream-link" href="${escapeHtml(link.url)}" target="_blank" rel="noreferrer">${escapeHtml(link.site)}</a>`
  ).join('');
  const episodesSection = document.querySelector('#anime-episodes-section');
  const episodesElement = document.querySelector('#anime-episodes');
  const metadataSection = document.querySelector('#anime-metadata-section');
  const metadataElement = document.querySelector('#anime-metadata');
  episodesSection.hidden = item.source !== 'otakudesu';
  metadataSection.hidden = item.source !== 'otakudesu';
  episodesElement.innerHTML = item.source === 'otakudesu'
    ? '<p class="episode-loading">Memuat judul episode...</p>'
    : '';
  metadataElement.innerHTML = item.source === 'otakudesu'
    ? '<p class="episode-loading">Memuat informasi anime...</p>'
    : '';
  updateSaveButton();
  elements.dialog.showModal();
  if (item.source === 'otakudesu') {
    try {
      const payload = await fetchOtakudesuApi(`/api/v1/detail/${encodeURIComponent(item.endpoint)}`);
      if (detailRequestId !== state.detailRequestId || state.activeItem?.id !== item.id) return;
      const detail = payload.anime_detail || {};
      const synopsis = Array.isArray(detail.sinopsis) ? detail.sinopsis.join('\n\n') : '';
      if (synopsis) document.querySelector('#detail-description').textContent = plainText(synopsis);
      if (detail.thumb) document.querySelector('#detail-art').style.backgroundImage = `url("${detail.thumb}")`;
      const metadata = Array.isArray(detail.detail) ? detail.detail : [];
      metadataElement.innerHTML = metadata.map((value) => {
        const [label, ...rest] = String(value).split(':');
        return `<div class="anime-info-row"><span>${escapeHtml(rest.length ? label.trim() : 'Info')}</span><span>${escapeHtml(rest.length ? rest.join(':').trim() : value)}</span></div>`;
      }).join('');
      const episodeList = Array.isArray(payload.episode_list) ? payload.episode_list : [];
      episodesElement.innerHTML = episodeList.length
        ? episodeList.map((episode, index) => `<div class="episode-row"><span>${String(index + 1).padStart(2, '0')}</span><span>${escapeHtml(episode.episode_title || 'Judul episode tidak tersedia')}</span><time>${escapeHtml(episode.episode_date || '')}</time></div>`).join('')
        : '<p class="episode-loading">Daftar judul episode tidak tersedia.</p>';
    } catch (error) {
      if (detailRequestId !== state.detailRequestId) return;
      episodesElement.textContent = 'Daftar episode sedang tidak tersedia.';
      metadataElement.textContent = 'Informasi anime sedang tidak tersedia.';
      console.error('Unable to load anime metadata:', error);
    }
  }
}

function updateSaveButton() {
  const button = document.querySelector('#detail-save');
  if (!state.activeItem) return;
  button.innerHTML = isSaved(state.activeItem) ? 'Tersimpan <span>★</span>' : 'Simpan cerita <span>＋</span>';
}

function toggleSaved(item) {
  if (!item) return;
  state.saved = isSaved(item)
    ? state.saved.filter((saved) => saved.id !== item.id)
    : [...state.saved, item];
  persistSaved();
  if (state.activeItem?.id === item.id) updateSaveButton();
  if (state.savedOnly) renderResults({ total: state.saved.length, hasNext: false });
  else renderResults({ total: state.total, hasNext: state.hasNext });
}

function selectFormat(format) {
  state.format = format;
  state.navigationPage = 'discover';
  state.page = 1;
  state.genre = 'all';
  state.savedOnly = false;
  document.querySelectorAll('.format-tab').forEach((tab) => {
    const active = tab.dataset.format === format;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  const scoreOption = elements.sort.querySelector('option[value="SCORE_DESC"]');
  scoreOption.disabled = format === 'manhwa';
  elements.animeStatusControl.hidden = format !== 'anime' || Boolean(state.search);
  elements.sortControl.hidden = format === 'anime';
  document.querySelector('#catalog-title').firstChild.textContent = 'Pilih duniamu';
  if (format === 'manhwa' && state.sort === 'SCORE_DESC') {
    state.sort = 'TRENDING_DESC';
    elements.sort.value = state.sort;
  }
  document.querySelectorAll('.nav-link').forEach((link) => link.classList.toggle('is-active', link.dataset.page === 'discover'));
  loadResults();
}

let searchTimer;
elements.search.addEventListener('input', () => {
  state.search = elements.search.value.trim();
  state.page = 1;
  state.savedOnly = false;
  elements.clearSearch.hidden = !elements.search.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadResults, 350);
});

elements.clearSearch.addEventListener('click', () => {
  elements.search.value = '';
  elements.search.dispatchEvent(new Event('input'));
  elements.search.focus();
});

elements.genres.addEventListener('click', (event) => {
  const button = event.target.closest('[data-genre]');
  if (!button) return;
  state.genre = button.dataset.genre;
  renderGenres();
  renderResults({ total: state.total, hasNext: state.hasNext });
});

elements.sort.addEventListener('change', () => {
  state.sort = elements.sort.value;
  state.page = 1;
  loadResults();
});

elements.animeStatus.addEventListener('change', () => {
  state.animeStatus = elements.animeStatus.value;
  state.page = 1;
  state.genre = 'all';
  loadResults();
});

document.querySelectorAll('.format-tab').forEach((tab) => {
  tab.addEventListener('click', () => selectFormat(tab.dataset.format));
});

document.querySelectorAll('.nav-link').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const page = link.dataset.page;
    const savedOnly = page === 'saved';
    state.savedOnly = savedOnly;
    state.navigationPage = page;
    if (page === 'watch-anime') state.format = 'anime';
    if (page === 'watch-donghua') state.format = 'donghua';
    if (page === 'discover') state.format = 'anime';
    state.page = 1;
    state.genre = 'all';
    const catalogTitle = document.querySelector('#catalog-title');
    const catalogHeading = page === 'watch-anime' ? 'Jelajahi Anime'
    : page === 'watch-donghua' ? 'Jelajahi Donghua'
      : page === 'saved' ? 'Tersimpan' : 'Pilih duniamu';
    catalogTitle.firstChild.textContent = catalogHeading;
    document.querySelectorAll('.format-tab').forEach((tab) => {
      const active = tab.dataset.format === state.format && !savedOnly;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    const scoreOption = elements.sort.querySelector('option[value="SCORE_DESC"]');
    scoreOption.disabled = state.format === 'manhwa';
    if (state.format === 'anime' && !state.search) elements.animeStatus.value = state.animeStatus;
    document.querySelectorAll('.nav-link').forEach((navLink) => navLink.classList.toggle('is-active', navLink === link));
    if (savedOnly) {
      elements.animeStatusControl.hidden = true;
      elements.sortControl.hidden = false;
      state.items = savedItems();
      renderGenres();
      renderResults({ total: state.saved.length, hasNext: false });
    } else loadResults();
    document.querySelector('#discover').scrollIntoView({ behavior: 'smooth' });
  });
});

elements.results.addEventListener('click', (event) => {
  const saveButton = event.target.closest('[data-save]');
  if (saveButton) return toggleSaved(findItem(saveButton.dataset.save));
  const openButton = event.target.closest('[data-open]');
  if (openButton) openDetails(findItem(openButton.dataset.open));
});

elements.previous.addEventListener('click', () => {
  if (state.page > 1) { state.page--; loadResults(); }
});
elements.next.addEventListener('click', () => {
  state.page++;
  loadResults();
});
document.querySelector('#retry-button').addEventListener('click', loadResults);
elements.featureOpen.addEventListener('click', () => openDetails(state.featuredItem));
document.querySelector('.search-shortcut').addEventListener('click', () => elements.search.focus());
document.querySelector('.dialog-close').addEventListener('click', () => elements.dialog.close());
document.querySelector('#detail-save').addEventListener('click', () => toggleSaved(state.activeItem));
document.querySelector('#trailer-play').addEventListener('click', () => {
  const trailer = state.activeItem?.trailer;
  if (!trailer?.id || trailer.site?.toLowerCase() !== 'youtube') return;
  const frame = document.querySelector('#trailer-frame');
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&rel=0`;
  frame.hidden = false;
  document.querySelector('#trailer-play').hidden = true;
});
elements.dialog.addEventListener('click', (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});
elements.dialog.addEventListener('close', () => {
  document.querySelector('#trailer-frame').src = 'about:blank';
});
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});

persistSaved();
loadResults();
