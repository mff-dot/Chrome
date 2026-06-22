/**
 * options.js — AutoFill Pro Profile Manager
 */
'use strict';

const $ = id => document.getElementById(id);

// ─── State ────────────────────────────────────────────────────────────────────

let profiles       = [];
let activeId       = null;
let editingFieldIdx = null; // null = add new, number = editing existing
let isJsonView     = false;

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  populateGeneratorSelect();
  bindEvents();
});

async function loadData() {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  profiles  = data.profiles       || [];
  activeId  = data.activeProfileId || (profiles[0] && profiles[0].id);
  renderSidebar();
  if (activeId) openProfile(activeId);
}

async function saveData() {
  await chrome.storage.local.set({ profiles, activeProfileId: activeId });
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function renderSidebar() {
  const list = $('profile-list');
  list.innerHTML = '';

  profiles.forEach(p => {
    const li = document.createElement('li');
    li.className = 'profile-item' + (p.id === activeId ? ' active' : '');
    li.dataset.id = p.id;
    li.innerHTML = `
      <span class="pi-name" title="${esc(p.name)}">${esc(p.name)}</span>
      <span class="pi-count">${(p.fields||[]).length}</span>`;
    li.addEventListener('click', () => openProfile(p.id));
    list.appendChild(li);
  });
}

function openProfile(id) {
  activeId = id;
  renderSidebar();

  const profile = getProfile(id);
  if (!profile) { showEditorState(false); return; }

  showEditorState(true);
  $('profile-name').value = profile.name || '';
  $('profile-desc').value = profile.description || '';
  isJsonView = false;
  $('btn-toggle-view').innerHTML = svgCode() + ' JSON';
  $('visual-view').style.display = '';
  $('json-view').style.display   = 'none';
  renderFields(profile.fields || []);
  clearEditorStatus();
}

function showEditorState(show) {
  $('empty-state').style.display = show ? 'none' : 'flex';
  $('editor').style.display      = show ? 'flex' : 'none';
}

// ─── Profile CRUD ─────────────────────────────────────────────────────────────

function createProfile() {
  const id = 'profile_' + Date.now();
  const p  = { id, name: 'New Profile', description: '', fields: [] };
  profiles.push(p);
  renderSidebar();
  openProfile(id);
}

function deleteProfile(id) {
  showConfirm(
    'Delete Profile',
    `Delete "${getProfile(id)?.name}"? This cannot be undone.`,
    async () => {
      profiles = profiles.filter(p => p.id !== id);
      if (activeId === id) {
        activeId = profiles[0]?.id || null;
      }
      await saveData();
      renderSidebar();
      if (activeId) openProfile(activeId);
      else showEditorState(false);
    }
  );
}

function saveCurrentProfile() {
  const profile = getProfile(activeId);
  if (!profile) return;

  if (isJsonView) {
    // Save from JSON editor
    const raw = $('json-editor').value;
    try {
      const parsed = JSON.parse(raw);
      profile.name        = parsed.name        || profile.name;
      profile.description = parsed.description || '';
      profile.fields      = parsed.fields      || [];
    } catch (err) {
      showEditorStatus('JSON parse error: ' + err.message, 'error');
      return;
    }
  } else {
    profile.name        = $('profile-name').value.trim() || 'Unnamed';
    profile.description = $('profile-desc').value.trim();
    // fields already updated in-memory by field editor
  }

  saveData().then(() => {
    renderSidebar();
    showEditorStatus('Saved!', 'success');
    setTimeout(clearEditorStatus, 2000);
  });
}

// ─── Field Rendering ──────────────────────────────────────────────────────────

function renderFields(fields) {
  const list = $('fields-list');
  $('field-count').textContent = fields.length;

  if (!fields.length) {
    list.innerHTML = '<div class="fields-empty">No fields yet. Click "Add Field" to define form mappings.</div>';
    return;
  }

  list.innerHTML = '';
  fields.forEach((field, idx) => {
    list.appendChild(buildFieldCard(field, idx));
  });
}

function buildFieldCard(field, idx) {
  const card = document.createElement('div');
  card.className = 'field-card' + (field.enabled === false ? ' disabled' : '');
  card.dataset.idx = idx;

  const chips = buildChips(field);
  card.innerHTML = `
    <div class="field-card-header">
      <span class="fc-drag">⠿</span>
      <span class="fc-label">${esc(field.label || '(unnamed)')}</span>
      <div class="fc-chips">${chips}</div>
      <div class="field-card-actions">
        <button class="mini-btn" data-action="toggle" title="${field.enabled === false ? 'Enable' : 'Disable'}">
          ${field.enabled === false ? '⊙' : '◉'}
        </button>
        <button class="mini-btn" data-action="edit" title="Edit field">✎</button>
        <button class="mini-btn" data-action="up"   title="Move up">↑</button>
        <button class="mini-btn" data-action="down" title="Move down">↓</button>
        <button class="mini-btn danger" data-action="delete" title="Delete">✕</button>
      </div>
    </div>`;

  card.querySelector('[data-action="edit"]').addEventListener('click', () => openFieldModal(idx));
  card.querySelector('[data-action="toggle"]').addEventListener('click', () => toggleField(idx));
  card.querySelector('[data-action="up"]').addEventListener('click', () => moveField(idx, -1));
  card.querySelector('[data-action="down"]').addEventListener('click', () => moveField(idx, 1));
  card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteField(idx));

  return card;
}

function buildChips(field) {
  const type = field.fieldType || 'auto';
  const mode = field.value?.mode || '?';
  let valueChip = '';

  if (mode === 'dynamic') {
    valueChip = `<span class="chip chip-gen" title="${esc(field.value.generator||'')}">⚡ ${esc(field.value.generator||'')}</span>`;
  } else if (mode === 'static') {
    valueChip = `<span class="chip chip-static" title="${esc(String(field.value.static||''))}">📌 ${esc(String(field.value.static||'').slice(0,20))}</span>`;
  } else if (mode === 'template') {
    valueChip = `<span class="chip chip-gen" title="${esc(field.value.template||'')}">🔤 template</span>`;
  } else if (mode === 'pick') {
    valueChip = `<span class="chip chip-gen">🎲 pick</span>`;
  }

  const disabledChip = field.enabled === false
    ? '<span class="chip chip-off">disabled</span>' : '';

  return `<span class="chip chip-type">${esc(type)}</span><span class="chip chip-mode">${esc(mode)}</span>${valueChip}${disabledChip}`;
}

function toggleField(idx) {
  const profile = getProfile(activeId);
  if (!profile) return;
  profile.fields[idx].enabled = profile.fields[idx].enabled === false ? true : false;
  renderFields(profile.fields);
}

function moveField(idx, dir) {
  const profile = getProfile(activeId);
  if (!profile) return;
  const fields = profile.fields;
  const newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= fields.length) return;
  [fields[idx], fields[newIdx]] = [fields[newIdx], fields[idx]];
  renderFields(fields);
}

function deleteField(idx) {
  const profile = getProfile(activeId);
  if (!profile) return;
  profile.fields.splice(idx, 1);
  renderFields(profile.fields);
}

// ─── Field Modal ──────────────────────────────────────────────────────────────

function openFieldModal(idx = null) {
  editingFieldIdx = idx;
  const profile   = getProfile(activeId);
  const field     = idx !== null ? profile.fields[idx] : null;

  $('modal-title').textContent    = idx !== null ? 'Edit Field' : 'Add Field';
  $('modal-confirm').textContent  = idx !== null ? 'Save Changes' : 'Add Field';

  // Populate
  $('f-label').value     = field?.label     || '';
  $('f-fieldtype').value = field?.fieldType || 'auto';
  $('f-transform').value = field?.transform || '';
  $('f-enabled').checked = field?.enabled !== false;

  // Mode
  const mode = field?.value?.mode || 'dynamic';
  $('f-mode').value = mode;
  switchValueMode(mode);

  // Generator
  if (mode === 'dynamic') {
    $('f-generator').value  = field?.value?.generator || '';
    $('f-params').value     = field?.value?.params ? JSON.stringify(field.value.params) : '';
  }
  if (mode === 'static') {
    $('f-static').value = field?.value?.static !== undefined ? String(field.value.static) : '';
  }
  if (mode === 'template') {
    $('f-template').value = field?.value?.template || '';
  }
  if (mode === 'pick') {
    $('f-options').value = (field?.value?.options || []).join('\n');
  }

  // Selectors
  const sels = field?.selectors || [{ type: 'id', value: '' }];
  renderSelectorsList(sels);

  $('field-modal').style.display = 'flex';
  setTimeout(() => $('f-label').focus(), 50);
}

function closeFieldModal() {
  $('field-modal').style.display = 'none';
  editingFieldIdx = null;
}

function collectFieldFromModal() {
  const mode = $('f-mode').value;
  let valueConfig;

  switch (mode) {
    case 'dynamic': {
      const paramsStr = $('f-params').value.trim();
      let params = {};
      if (paramsStr) { try { params = JSON.parse(paramsStr); } catch { params = {}; } }
      valueConfig = { mode: 'dynamic', generator: $('f-generator').value, params };
      break;
    }
    case 'static': {
      const raw = $('f-static').value;
      const val = raw === 'true' ? true : raw === 'false' ? false : raw;
      valueConfig = { mode: 'static', static: val };
      break;
    }
    case 'template':
      valueConfig = { mode: 'template', template: $('f-template').value };
      break;
    case 'pick': {
      const options = $('f-options').value.split('\n').map(s => s.trim()).filter(Boolean);
      valueConfig = { mode: 'pick', options };
      break;
    }
  }

  const selectors = collectSelectors();

  const field = {
    label:     $('f-label').value.trim() || '(unnamed)',
    selectors,
    fieldType: $('f-fieldtype').value,
    value:     valueConfig,
    enabled:   $('f-enabled').checked,
  };

  const transform = $('f-transform').value;
  if (transform) field.transform = transform;
  else delete field.transform;

  return field;
}

function confirmFieldModal() {
  const profile = getProfile(activeId);
  if (!profile) return;

  const field = collectFieldFromModal();
  if (editingFieldIdx !== null) {
    profile.fields[editingFieldIdx] = field;
  } else {
    profile.fields.push(field);
  }

  renderFields(profile.fields);
  closeFieldModal();
}

// ─── Selectors (modal) ───────────────────────────────────────────────────────

function renderSelectorsList(sels) {
  const container = $('selectors-list');
  container.innerHTML = '';
  sels.forEach(sel => addSelectorRow(sel.type, sel.value));
}

function addSelectorRow(type = 'id', value = '') {
  const container = $('selectors-list');
  const row = document.createElement('div');
  row.className = 'selector-row';
  row.innerHTML = `
    <select class="selector-type">
      <option value="id"          ${type==='id'          ?'selected':''}>id</option>
      <option value="name"        ${type==='name'        ?'selected':''}>name</option>
      <option value="css"         ${type==='css'         ?'selected':''}>css</option>
      <option value="xpath"       ${type==='xpath'       ?'selected':''}>xpath</option>
      <option value="label-text"  ${type==='label-text'  ?'selected':''}>label text</option>
      <option value="placeholder" ${type==='placeholder' ?'selected':''}>placeholder</option>
      <option value="aria-label"  ${type==='aria-label'  ?'selected':''}>aria-label</option>
      <option value="autocomplete"${type==='autocomplete'?'selected':''}>autocomplete</option>
      <option value="data"        ${type==='data'        ?'selected':''}>data-*</option>
      <option value="title"       ${type==='title'       ?'selected':''}>title</option>
    </select>
    <input class="selector-value" type="text" value="${esc(value)}" placeholder="Selector value">
    <button class="selector-remove" title="Remove">✕</button>`;

  row.querySelector('.selector-remove').addEventListener('click', () => row.remove());
  container.appendChild(row);
}

function collectSelectors() {
  return [...$('selectors-list').querySelectorAll('.selector-row')].map(row => ({
    type:  row.querySelector('.selector-type').value,
    value: row.querySelector('.selector-value').value.trim(),
  })).filter(s => s.value);
}

// ─── Value mode switch ────────────────────────────────────────────────────────

function switchValueMode(mode) {
  ['dynamic', 'static', 'template', 'pick'].forEach(m => {
    $('panel-' + m).style.display = m === mode ? 'flex' : 'none';
  });
}

// ─── Generator select ─────────────────────────────────────────────────────────

function populateGeneratorSelect() {
  const sel = $('f-generator');
  const gens = FakerData.listGenerators();

  // Group by prefix
  const groups = {};
  gens.forEach(g => {
    const [ns] = g.split('.');
    groups[ns] = groups[ns] || [];
    groups[ns].push(g);
  });

  const nsLabels = {
    person: '👤 Person', internet: '🌐 Internet', phone: '📞 Phone',
    address: '🏠 Address', company: '🏢 Company', finance: '💳 Finance',
    date: '📅 Date', number: '🔢 Number', lorem: '📝 Lorem', color: '🎨 Color',
  };

  Object.entries(groups).forEach(([ns, items]) => {
    const og = document.createElement('optgroup');
    og.label = nsLabels[ns] || ns;
    items.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      og.appendChild(opt);
    });
    sel.appendChild(og);
  });
}

// ─── JSON view ────────────────────────────────────────────────────────────────

function toggleJsonView() {
  const profile = getProfile(activeId);
  if (!profile) return;

  isJsonView = !isJsonView;

  if (isJsonView) {
    // Sync visual → JSON
    profile.name        = $('profile-name').value.trim() || 'Unnamed';
    profile.description = $('profile-desc').value.trim();
    const jsonStr = JSON.stringify({
      id:          profile.id,
      name:        profile.name,
      description: profile.description,
      fields:      profile.fields,
    }, null, 2);
    $('json-editor').value = jsonStr;
    $('json-error').style.display = 'none';
    $('visual-view').style.display = 'none';
    $('json-view').style.display   = 'flex';
    $('btn-toggle-view').innerHTML = svgVisual() + ' Visual';
  } else {
    // Sync JSON → visual
    const raw = $('json-editor').value;
    try {
      const parsed = JSON.parse(raw);
      profile.name        = parsed.name        || profile.name;
      profile.description = parsed.description || '';
      profile.fields      = parsed.fields      || [];
      $('profile-name').value = profile.name;
      $('profile-desc').value = profile.description;
      renderFields(profile.fields);
      $('json-error').style.display = 'none';
    } catch (err) {
      $('json-error').textContent   = '⚠ ' + err.message;
      $('json-error').style.display = 'block';
      isJsonView = true; // stay in json view
      return;
    }
    $('visual-view').style.display = '';
    $('json-view').style.display   = 'none';
    $('btn-toggle-view').innerHTML = svgCode() + ' JSON';
  }
}

// ─── Import / Export ─────────────────────────────────────────────────────────

function exportProfile() {
  const profile = getProfile(activeId);
  if (!profile) return;
  const json = JSON.stringify(profile, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = (profile.name.replace(/\s+/g, '_') || 'profile') + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function importProfileFile(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      // Accept single profile or array of profiles
      const toImport = Array.isArray(parsed) ? parsed : [parsed];
      for (const p of toImport) {
        if (!p.name) continue;
        p.id = 'profile_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        profiles.push(p);
      }
      await saveData();
      renderSidebar();
      if (toImport[0]) openProfile(toImport[toImport.length - 1].id);
      showEditorStatus('Imported ' + toImport.length + ' profile(s).', 'success');
    } catch (err) {
      alert('Import failed: ' + err.message);
    }
  };
  reader.readAsText(file);
}

// ─── Confirm modal ────────────────────────────────────────────────────────────

let confirmCallback = null;

function showConfirm(title, message, onConfirm) {
  $('confirm-title').textContent   = title;
  $('confirm-message').textContent = message;
  confirmCallback = onConfirm;
  $('confirm-modal').style.display = 'flex';
}

function hideConfirm() {
  $('confirm-modal').style.display = 'none';
  confirmCallback = null;
}

// ─── Bind Events ─────────────────────────────────────────────────────────────

function bindEvents() {
  $('btn-add-profile').addEventListener('click', createProfile);
  $('btn-create-first').addEventListener('click', createProfile);
  $('btn-save').addEventListener('click', saveCurrentProfile);
  $('btn-delete-profile').addEventListener('click', () => deleteProfile(activeId));
  $('btn-toggle-view').addEventListener('click', toggleJsonView);
  $('btn-export').addEventListener('click', exportProfile);
  $('btn-add-field').addEventListener('click', () => openFieldModal(null));
  $('btn-format-json').addEventListener('click', () => {
    try {
      $('json-editor').value = JSON.stringify(JSON.parse($('json-editor').value), null, 2);
      $('json-error').style.display = 'none';
    } catch (e) {
      $('json-error').textContent = '⚠ ' + e.message;
      $('json-error').style.display = 'block';
    }
  });

  $('f-mode').addEventListener('change', e => switchValueMode(e.target.value));
  $('f-add-selector').addEventListener('click', () => addSelectorRow());

  $('modal-close').addEventListener('click', closeFieldModal);
  $('modal-cancel').addEventListener('click', closeFieldModal);
  $('modal-confirm').addEventListener('click', confirmFieldModal);

  $('confirm-cancel').addEventListener('click', hideConfirm);
  $('confirm-ok').addEventListener('click', () => {
    if (confirmCallback) confirmCallback();
    hideConfirm();
  });

  $('btn-import').addEventListener('click', () => $('import-input').click());
  $('import-input').addEventListener('change', e => {
    if (e.target.files[0]) importProfileFile(e.target.files[0]);
    e.target.value = '';
  });

  // Close modals on overlay click
  $('field-modal').addEventListener('click', e => {
    if (e.target === $('field-modal')) closeFieldModal();
  });
  $('confirm-modal').addEventListener('click', e => {
    if (e.target === $('confirm-modal')) hideConfirm();
  });

  // Live JSON validation
  $('json-editor').addEventListener('input', () => {
    try {
      JSON.parse($('json-editor').value);
      $('json-error').style.display = 'none';
    } catch (e) {
      $('json-error').textContent   = '⚠ ' + e.message;
      $('json-error').style.display = 'block';
    }
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getProfile(id) { return profiles.find(p => p.id === id) || null; }

function showEditorStatus(msg, type = 'info') {
  const el = $('editor-status');
  el.textContent = msg;
  el.className   = 'status-bar ' + type;
  el.style.display = 'block';
}
function clearEditorStatus() {
  $('editor-status').style.display = 'none';
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function svgCode() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`;
}
function svgVisual() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`;
}
