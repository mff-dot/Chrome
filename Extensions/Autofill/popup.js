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
  $('btn-capture-profile').addEventListener('click', captureProfileFromPage);

  $('btn-settings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  $('btn-manage').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
}

async function captureProfileFromPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) { showStatus('No active tab found.', 'error'); return; }

  if (isRestrictedUrl(tab.url)) {
    showStatus('Cannot capture on this page (browser/internal URL).', 'error');
    return;
  }

  const alive = await ensureContentScriptReady(tab.id);
  if (!alive) {
    showStatus('Cannot capture this page. Reload tab and try again.', 'error');
    return;
  }

  setButtonsDisabled(true);
  showStatus('Capturing current form values…', 'info');

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'captureProfileFromPage' });
    if (!response || !response.success || !response.profile) {
      showStatus('Capture failed: ' + (response?.error || 'unknown error'), 'error');
      return;
    }

    const data = await chrome.storage.local.get(['profiles']);
    const current = data.profiles || [];
    current.push(response.profile);
    activeProfileId = response.profile.id;

    await chrome.storage.local.set({ profiles: current, activeProfileId });
    profiles = current;
    await loadProfiles();

    showStatus(`Saved profile with ${response.fieldCount || 0} field${(response.fieldCount || 0) !== 1 ? 's' : ''}.`, 'success');
  } catch (err) {
    showStatus('Capture error: ' + err.message, 'error');
  } finally {
    setButtonsDisabled(false);
  }
}

// ─── Fill ─────────────────────────────────────────────────────────────────────

async function triggerFill(mode) {
  const profile = getActiveProfile();
  if (!profile) { showStatus('No profile selected.', 'error'); return; }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) { showStatus('No active tab found.', 'error'); return; }

  if (isRestrictedUrl(tab.url)) {
    showStatus('Cannot fill this page (browser/internal URL).', 'error');
    return;
  }

  // Ensure content script is alive; inject if needed (e.g. tab opened before extension install/update)
  const alive = await ensureContentScriptReady(tab.id);
  if (!alive) {
    showStatus('Cannot fill this page. Reload tab and try again.', 'error');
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

async function ensureContentScriptReady(tabId) {
  if (await pingContentScript(tabId)) return true;

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['faker.js', 'content.js'],
    });
  } catch {
    return false;
  }

  return pingContentScript(tabId);
}

function isRestrictedUrl(url = '') {
  return /^(chrome|chrome-extension|edge|about|devtools|view-source):/i.test(url);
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
  $('btn-capture-profile').disabled = disabled;
}
