/**
 * popup.js — AutoFill Pro popup controller
 */
'use strict';

const $ = id => document.getElementById(id);

let profiles = [];
let activeProfileId = null;

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  await loadProfiles();
  bindEvents();
});

async function loadProfiles() {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  profiles         = data.profiles        || [];
  activeProfileId  = data.activeProfileId || (profiles[0] && profiles[0].id);

  const sel = $('profile-select');
  sel.innerHTML = '';

  if (!profiles.length) {
    sel.innerHTML = '<option value="">No profiles — add one in settings</option>';
    return;
  }

  profiles.forEach(p => {
    const opt = document.createElement('option');
    opt.value       = p.id;
    opt.textContent = p.name;
    if (p.id === activeProfileId) opt.selected = true;
    sel.appendChild(opt);
  });

  updateMeta();
}

function updateMeta() {
  const profile = getActiveProfile();
  const meta = $('profile-meta');
  if (!profile) { meta.textContent = ''; return; }
  const count = (profile.fields || []).filter(f => f.enabled !== false).length;
  meta.innerHTML = `<span>${count}</span> field${count !== 1 ? 's' : ''} · ${profile.description || ''}`;
}

function getActiveProfile() {
  const id = $('profile-select').value;
  return profiles.find(p => p.id === id) || null;
}

// ─── Events ───────────────────────────────────────────────────────────────────

function bindEvents() {
  $('profile-select').addEventListener('change', async () => {
    activeProfileId = $('profile-select').value;
    await chrome.storage.local.set({ activeProfileId });
    updateMeta();
    clearStatus();
  });

  $('btn-fill-missing').addEventListener('click', () => triggerFill('missing'));
  $('btn-fill-all').addEventListener('click',     () => triggerFill('all'));

  $('btn-settings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  $('btn-manage').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
}

// ─── Fill ─────────────────────────────────────────────────────────────────────

async function triggerFill(mode) {
  const profile = getActiveProfile();
  if (!profile) { showStatus('No profile selected.', 'error'); return; }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) { showStatus('No active tab found.', 'error'); return; }

  // Ensure content script is alive (it may not be on chrome:// pages)
  const alive = await pingContentScript(tab.id);
  if (!alive) {
    showStatus('Cannot fill this page (restricted URL).', 'error');
    return;
  }

  setButtonsDisabled(true);
  showStatus('Filling form…', 'info');

  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      action:  'fillForm',
      profile: profile,
      mode:    mode
    });

    if (response && response.success) {
      const { filled, skipped } = response;
      showStatus(`✓ Filled ${filled} field${filled !== 1 ? 's' : ''}` +
                 (skipped ? ` · ${skipped} skipped` : ''), 'success');
    } else {
      showStatus('Fill failed: ' + (response?.error || 'unknown error'), 'error');
    }
  } catch (err) {
    showStatus('Error: ' + err.message, 'error');
  } finally {
    setButtonsDisabled(false);
  }
}

async function pingContentScript(tabId) {
  try {
    const resp = await chrome.tabs.sendMessage(tabId, { action: 'ping' });
    return resp && resp.alive;
  } catch {
    return false;
  }
}

// ─── UI Helpers ───────────────────────────────────────────────────────────────

function showStatus(msg, type = 'info') {
  const bar = $('status-bar');
  bar.textContent = msg;
  bar.className   = 'status-bar ' + type;
  bar.style.display = 'block';
}

function clearStatus() {
  const bar = $('status-bar');
  bar.style.display = 'none';
}

function setButtonsDisabled(disabled) {
  $('btn-fill-missing').disabled = disabled;
  $('btn-fill-all').disabled     = disabled;
}
