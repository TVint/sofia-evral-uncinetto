/**
 * Sofia Evral – Area Riservata CMS Controller (ES Module)
 * Supports GitHub Fine-Grained PAT (live commits via REST API) & Local Demo Mode.
 */

import { GitHubCMSClient, inferGitHubRepoFromLocation } from './github-api.js';
import { compressImage, formatBytes } from './image-compressor.js';

const AUTH_STORAGE_KEY = 'sofia_evral_gh_auth_v1';
const DEMO_STORAGE_KEY = 'sofia_evral_demo_works_v1';
const WORKS_JSON_PATH = 'data/works.json';

const state = {
  mode: null, // 'github' | 'demo'
  client: null,
  worksDoc: { updatedAt: '', contact: {}, works: [] },
  worksSha: null,
  preparedImage: null, // { dataUrl, base64, ext, width, height, byteSize, originalSize, filename }
  pendingDeleteWork: null,
  busy: false,
};

const dom = {
  authScreen: document.getElementById('authScreen'),
  dashboardScreen: document.getElementById('dashboardScreen'),
  authForm: document.getElementById('authForm'),
  ghOwner: document.getElementById('ghOwner'),
  ghRepo: document.getElementById('ghRepo'),
  ghToken: document.getElementById('ghToken'),
  connectBtn: document.getElementById('connectBtn'),
  demoModeBtn: document.getElementById('demoModeBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  modeBadge: document.getElementById('modeBadge'),
  modeBadgeText: document.getElementById('modeBadgeText'),
  addWorkForm: document.getElementById('addWorkForm'),
  workTitle: document.getElementById('workTitle'),
  workCategory: document.getElementById('workCategory'),
  workHours: document.getElementById('workHours'),
  workMaterials: document.getElementById('workMaterials'),
  workDescription: document.getElementById('workDescription'),
  workStyle: document.getElementById('workStyle'),
  dropzone: document.getElementById('dropzone'),
  photoInput: document.getElementById('workPhotoInput'),
  uploadPreview: document.getElementById('uploadPreview'),
  uploadPreviewImg: document.getElementById('uploadPreviewImg'),
  uploadPreviewName: document.getElementById('uploadPreviewName'),
  uploadPreviewMeta: document.getElementById('uploadPreviewMeta'),
  clearPhotoBtn: document.getElementById('clearPhotoBtn'),
  publishBtn: document.getElementById('publishBtn'),
  worksAdminList: document.getElementById('worksAdminList'),
  worksCount: document.getElementById('worksCount'),
  demoResetWrap: document.getElementById('demoResetWrap'),
  resetDemoBtn: document.getElementById('resetDemoBtn'),
  deleteModal: document.getElementById('deleteModal'),
  deleteModalText: document.getElementById('deleteModalText'),
  cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
  confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
  toast: document.getElementById('toast'),
};

/* ---------- Init ---------- */
document.addEventListener('DOMContentLoaded', () => {
  prefillRepoFields();
  bindEvents();
  tryAutoLogin();
});

function prefillRepoFields() {
  const inferred = inferGitHubRepoFromLocation();
  if (inferred.owner && !dom.ghOwner.value) dom.ghOwner.value = inferred.owner;
  if (inferred.repo) dom.ghRepo.value = inferred.repo;
}

function bindEvents() {
  dom.authForm.addEventListener('submit', handleGitHubLogin);
  dom.demoModeBtn.addEventListener('click', enterDemoMode);
  dom.logoutBtn.addEventListener('click', handleLogout);

  // Drag & Drop photo upload
  dom.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dom.dropzone.classList.add('is-dragover');
  });
  dom.dropzone.addEventListener('dragleave', () => {
    dom.dropzone.classList.remove('is-dragover');
  });
  dom.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dom.dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handlePhotoFile(file);
  });
  dom.photoInput.addEventListener('change', () => {
    const file = dom.photoInput.files?.[0];
    if (file) handlePhotoFile(file);
  });
  dom.clearPhotoBtn.addEventListener('click', clearPreparedPhoto);

  // Add work form submit
  dom.addWorkForm.addEventListener('submit', handlePublishWork);

  // Demo reset
  dom.resetDemoBtn.addEventListener('click', handleResetDemo);

  // Delete modal
  dom.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  dom.deleteModal.addEventListener('click', (e) => {
    if (e.target === dom.deleteModal) closeDeleteModal();
  });
  dom.confirmDeleteBtn.addEventListener('click', executeDeleteWork);
}

/* ---------- Auth Flows ---------- */
async function tryAutoLogin() {
  try {
    const saved = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!saved) return;
    const creds = JSON.parse(saved);
    if (creds?.token && creds?.owner && creds?.repo) {
      dom.ghOwner.value = creds.owner;
      dom.ghRepo.value = creds.repo;
      dom.ghToken.value = creds.token;
      await connectGitHub(creds);
    }
  } catch {
    // Wait for manual login
  }
}

async function handleGitHubLogin(e) {
  e.preventDefault();
  const creds = {
    owner: dom.ghOwner.value.trim(),
    repo: dom.ghRepo.value.trim(),
    token: dom.ghToken.value.trim(),
  };

  if (!creds.owner || !creds.repo || !creds.token) {
    showToast('Compila tutti i campi per accedere con GitHub.', true);
    return;
  }

  await connectGitHub(creds);
}

async function connectGitHub(creds) {
  setBusy(true, dom.connectBtn, 'Verifica token...');
  try {
    const client = new GitHubCMSClient(creds);
    const info = await client.verifyAccess();
    client.branch = info.defaultBranch || 'main';

    const { data, sha } = await client.getJson(WORKS_JSON_PATH);
    state.mode = 'github';
    state.client = client;
    state.worksDoc = data;
    state.worksSha = sha;

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(creds));
    showDashboard(`GitHub · ${info.fullName}`, false);
    renderWorksList();
    showToast('Connessione a GitHub riuscita!');
  } catch (err) {
    console.error(err);
    showToast(
      `Accesso non riuscito: ${err.message}. Controlla owner, nome repo e permessi Contents (Read & Write) del token.`,
      true
    );
  } finally {
    setBusy(false, dom.connectBtn, 'Accedi con GitHub');
  }
}

async function enterDemoMode() {
  state.mode = 'demo';
  state.client = null;

  // Load base works.json
  let baseDoc = { updatedAt: new Date().toISOString(), contact: {}, works: [] };
  try {
    const res = await fetch(`data/works.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) baseDoc = await res.json();
  } catch {
    // fallback empty
  }

  // Override with localStorage demo edits if present
  try {
    const savedDemo = localStorage.getItem(DEMO_STORAGE_KEY);
    if (savedDemo) {
      const parsed = JSON.parse(savedDemo);
      if (Array.isArray(parsed)) baseDoc.works = parsed;
    }
  } catch {
    // ignore
  }

  state.worksDoc = baseDoc;
  showDashboard('Modalità Demo Locale', true);
  renderWorksList();
  showToast('Modalità Demo attiva: le modifiche vengono salvate nel tuo browser.');
}

function handleLogout() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  state.mode = null;
  state.client = null;
  state.worksSha = null;
  dom.ghToken.value = '';
  clearPreparedPhoto();

  dom.dashboardScreen.classList.add('is-hidden');
  dom.authScreen.classList.remove('is-hidden');
  dom.logoutBtn.classList.add('is-hidden');
  dom.modeBadge.classList.add('is-hidden');
  showToast('Disconnessione effettuata.');
}

function showDashboard(badgeLabel, isDemo) {
  dom.authScreen.classList.add('is-hidden');
  dom.dashboardScreen.classList.remove('is-hidden');
  dom.logoutBtn.classList.remove('is-hidden');
  dom.modeBadge.classList.remove('is-hidden');
  dom.modeBadge.classList.toggle('mode-badge--demo', isDemo);
  dom.modeBadgeText.textContent = badgeLabel;
  dom.demoResetWrap.classList.toggle('is-hidden', !isDemo);
}

/* ---------- Image Handling & Compression ---------- */
async function handlePhotoFile(file) {
  try {
    const compressed = await compressImage(file, { maxSide: 1400, quality: 0.84 });
    state.preparedImage = {
      ...compressed,
      originalName: file.name,
    };

    dom.uploadPreviewImg.src = compressed.dataUrl;
    dom.uploadPreviewName.textContent = file.name;
    dom.uploadPreviewMeta.textContent = `${compressed.width}×${compressed.height}px · ${formatBytes(
      compressed.byteSize
    )} (da ${formatBytes(compressed.originalSize)}) · ${compressed.ext.toUpperCase()}`;
    dom.uploadPreview.classList.remove('is-hidden');
  } catch (err) {
    showToast(err.message || 'Errore nella compressione dell\'immagine.', true);
    clearPreparedPhoto();
  }
}

function clearPreparedPhoto() {
  state.preparedImage = null;
  dom.photoInput.value = '';
  dom.uploadPreview.classList.add('is-hidden');
  dom.uploadPreviewImg.src = '';
}

/* ---------- Publish New Work ---------- */
async function handlePublishWork(e) {
  e.preventDefault();
  if (state.busy) return;

  const title = dom.workTitle.value.trim();
  const category = dom.workCategory.value;
  const hours = dom.workHours.value.trim() || 'Lavorazione artigianale';
  const materials = dom.workMaterials.value.trim() || 'Filati naturali selezionati';
  const description = dom.workDescription.value.trim();
  const style = dom.workStyle.value || 'polaroid';

  if (!title || !description) {
    showToast('Inserisci almeno titolo e descrizione poetica.', true);
    return;
  }

  if (!state.preparedImage) {
    showToast('Carica una fotografia dell\'opera prima di pubblicare.', true);
    return;
  }

  const slug = `${slugify(title)}-${Date.now().toString(36).slice(-4)}`;
  const imageRelPath = `assets/works/${slug}.${state.preparedImage.ext}`;

  const newWork = {
    id: slug,
    title,
    category,
    description,
    materials,
    hours,
    image: state.mode === 'demo' ? state.preparedImage.dataUrl : imageRelPath,
    style,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  setBusy(true, dom.publishBtn, 'Pubblicazione in corso...');

  try {
    if (state.mode === 'demo') {
      state.worksDoc.works.unshift(newWork);
      saveDemoWorks();
      resetWorkForm();
      renderWorksList();
      showToast('Opera salvata in Modalità Demo! Clicca "Vedi Sito" per ammirarla in galleria.');
    } else {
      // 1. Upload compressed image to assets/works/
      await state.client.putBinaryFile(
        imageRelPath,
        state.preparedImage.base64,
        `feat(works): aggiunta foto opera "${title}"`
      );

      // 2. Refresh latest works.json SHA to avoid conflicts, then prepend work
      const latest = await state.client.getJson(WORKS_JSON_PATH);
      const updatedDoc = {
        ...latest.data,
        updatedAt: new Date().toISOString(),
        works: [newWork, ...(latest.data.works || [])],
      };

      const putRes = await state.client.putTextFile(
        WORKS_JSON_PATH,
        JSON.stringify(updatedDoc, null, 2) + '\n',
        `feat(works): pubblicata nuova opera "${title}"`,
        latest.sha
      );

      state.worksDoc = updatedDoc;
      state.worksSha = putRes.content?.sha || null;
      resetWorkForm();
      renderWorksList();
      showToast('Opera pubblicata! Sarà visibile sul sito entro 30-60 secondi.');
    }
  } catch (err) {
    console.error(err);
    showToast(`Errore durante la pubblicazione: ${err.message}`, true);
  } finally {
    setBusy(false, dom.publishBtn, 'Pubblica Opera');
  }
}

function resetWorkForm() {
  dom.addWorkForm.reset();
  clearPreparedPhoto();
}

/* ---------- Reorder & Delete Works ---------- */
function renderWorksList() {
  const works = state.worksDoc.works || [];
  dom.worksCount.textContent = `${works.length} ${works.length === 1 ? 'opera' : 'opere'}`;
  dom.worksAdminList.innerHTML = '';

  if (works.length === 0) {
    dom.worksAdminList.innerHTML =
      '<p style="color:var(--sage-medium);font-size:0.92rem;padding:1.5rem 0;">Nessuna opera presente. Aggiungi la prima dal modulo a sinistra.</p>';
    return;
  }

  works.forEach((work, idx) => {
    const row = document.createElement('article');
    row.className = 'work-row';

    row.innerHTML = `
      <img class="work-row__thumb" src="${escapeAttr(work.image)}" alt="${escapeAttr(work.title)}" loading="lazy">
      <div class="work-row__info">
        <div class="work-row__cat">${escapeHtml(work.category)} · ${escapeHtml(work.hours || '')}</div>
        <h3 class="work-row__title">${escapeHtml(work.title)}</h3>
        <div class="work-row__meta">${escapeHtml(work.materials || '')}</div>
      </div>
      <div class="work-row__actions">
        <button type="button" class="icon-btn" data-action="up" title="Sposta in alto" aria-label="Sposta ${escapeAttr(work.title)} in alto" ${idx === 0 ? 'disabled' : ''}>
          &uarr;
        </button>
        <button type="button" class="icon-btn" data-action="down" title="Sposta in basso" aria-label="Sposta ${escapeAttr(work.title)} in basso" ${idx === works.length - 1 ? 'disabled' : ''}>
          &darr;
        </button>
        <button type="button" class="icon-btn icon-btn--delete" data-action="delete" title="Elimina opera" aria-label="Elimina ${escapeAttr(work.title)}">
          &times;
        </button>
      </div>
    `;

    row.querySelector('[data-action="up"]')?.addEventListener('click', () => moveWork(idx, -1));
    row.querySelector('[data-action="down"]')?.addEventListener('click', () => moveWork(idx, 1));
    row.querySelector('[data-action="delete"]')?.addEventListener('click', () => openDeleteModal(work));

    dom.worksAdminList.appendChild(row);
  });
}

async function moveWork(index, delta) {
  if (state.busy) return;
  const works = [...(state.worksDoc.works || [])];
  const targetIdx = index + delta;
  if (targetIdx < 0 || targetIdx >= works.length) return;

  [works[index], works[targetIdx]] = [works[targetIdx], works[index]];

  state.busy = true;
  try {
    if (state.mode === 'demo') {
      state.worksDoc.works = works;
      saveDemoWorks();
      renderWorksList();
      showToast('Ordine aggiornato in Modalità Demo.');
    } else {
      const latest = await state.client.getJson(WORKS_JSON_PATH);
      const updatedDoc = {
        ...latest.data,
        updatedAt: new Date().toISOString(),
        works,
      };
      const putRes = await state.client.putTextFile(
        WORKS_JSON_PATH,
        JSON.stringify(updatedDoc, null, 2) + '\n',
        'chore(works): aggiornato ordine opere in galleria',
        latest.sha
      );
      state.worksDoc = updatedDoc;
      state.worksSha = putRes.content?.sha || null;
      renderWorksList();
      showToast('Ordine salvato! Il sito si aggiornerà entro 30-60 secondi.');
    }
  } catch (err) {
    console.error(err);
    showToast(`Errore nel salvataggio dell'ordine: ${err.message}`, true);
  } finally {
    state.busy = false;
  }
}

function openDeleteModal(work) {
  state.pendingDeleteWork = work;
  dom.deleteModalText.textContent = `Vuoi davvero eliminare "${work.title}" dal portfolio? Questa azione non può essere annullata.`;
  dom.deleteModal.hidden = false;
}

function closeDeleteModal() {
  state.pendingDeleteWork = null;
  dom.deleteModal.hidden = true;
}

async function executeDeleteWork() {
  const work = state.pendingDeleteWork;
  if (!work || state.busy) return;

  setBusy(true, dom.confirmDeleteBtn, 'Eliminazione...');
  try {
    if (state.mode === 'demo') {
      state.worksDoc.works = state.worksDoc.works.filter((w) => w.id !== work.id);
      saveDemoWorks();
      closeDeleteModal();
      renderWorksList();
      showToast(`"${work.title}" rimossa in Modalità Demo.`);
    } else {
      // 1. Update works.json first
      const latest = await state.client.getJson(WORKS_JSON_PATH);
      const filtered = (latest.data.works || []).filter((w) => w.id !== work.id);
      const updatedDoc = {
        ...latest.data,
        updatedAt: new Date().toISOString(),
        works: filtered,
      };

      const putRes = await state.client.putTextFile(
        WORKS_JSON_PATH,
        JSON.stringify(updatedDoc, null, 2) + '\n',
        `chore(works): rimossa opera "${work.title}"`,
        latest.sha
      );

      // 2. Delete associated image file if it lives inside assets/works/
      if (work.image && work.image.startsWith('assets/works/')) {
        await state.client.deleteFile(
          work.image,
          `chore(works): rimossa immagine opera "${work.title}"`
        );
      }

      state.worksDoc = updatedDoc;
      state.worksSha = putRes.content?.sha || null;
      closeDeleteModal();
      renderWorksList();
      showToast(`"${work.title}" eliminata! Sarà rimossa dal sito entro 30-60 secondi.`);
    }
  } catch (err) {
    console.error(err);
    showToast(`Errore durante l'eliminazione: ${err.message}`, true);
  } finally {
    setBusy(false, dom.confirmDeleteBtn, 'Elimina definitivamente');
  }
}

/* ---------- Demo Storage Helpers ---------- */
function saveDemoWorks() {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state.worksDoc.works));
  } catch {
    showToast('Spazio browser esaurito per la Modalità Demo. Prova con una foto più leggera.', true);
  }
}

async function handleResetDemo() {
  localStorage.removeItem(DEMO_STORAGE_KEY);
  await enterDemoMode();
  showToast('Opere di esempio ripristinate.');
}

/* ---------- UI Helpers ---------- */
function setBusy(busy, btn, label) {
  state.busy = busy;
  if (btn) {
    btn.disabled = busy;
    if (label) btn.textContent = label;
  }
}

let toastTimer = null;
function showToast(message, isError = false) {
  dom.toast.textContent = message;
  dom.toast.classList.toggle('toast--error', isError);
  dom.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('is-visible');
  }, 4800);
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'opera';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str);
}
