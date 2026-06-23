/**
 * content.js — AutoFill Pro form filler
 * Injected into every page. Listens for fill commands from the popup.
 * Depends on faker.js being loaded first (via manifest content_scripts order).
 */
(() => {
  'use strict';

  // ─── Message Handler ─────────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'fillForm') {
      (async () => {
        try {
          const result = await fillForm(message.profile, message.mode);
          sendResponse({ success: true, filled: result.filled, skipped: result.skipped });
        } catch (err) {
          console.error('[AutoFill] Fill error:', err);
          sendResponse({ success: false, error: err.message });
        }
      })();
    } else if (message.action === 'captureProfileFromPage') {
      (async () => {
        try {
          const result = captureProfileFromPage();
          sendResponse({ success: true, profile: result.profile, fieldCount: result.fieldCount });
        } catch (err) {
          console.error('[AutoFill] Capture error:', err);
          sendResponse({ success: false, error: err.message });
        }
      })();
    } else if (message.action === 'ping') {
      sendResponse({ alive: true });
    }
    return true; // keep message channel open
  });

  // ─── Main Fill Function ───────────────────────────────────────────────────────

  async function fillForm(profile, mode = 'missing') {
    const fields = profile.fields || [];
    let filled = 0, skipped = 0;

    for (const field of fields) {
      if (field.enabled === false) continue;

      const elements = findElements(field);
      if (!elements || elements.length === 0) { skipped++; continue; }

      const resolvedValue = FakerData.resolveValue(field.value);
      const fieldType     = field.fieldType || 'auto';

      for (const element of elements) {
        const detectedType = fieldType === 'auto' ? detectFieldType(element) : fieldType;

        if (!isRequiredField(element)) { skipped++; continue; }

        if (mode === 'missing' && !isEmpty(element, detectedType)) { skipped++; continue; }

        try {
          await setFieldValue(element, detectedType, resolvedValue, field.value);
          if (field.transform) applyTransform(element, field.transform);
          filled++;
        } catch (err) {
          console.warn('[AutoFill] Could not fill field:', field.label || field, err);
          skipped++;
        }
      }
    }

    return { filled, skipped };
  }

  function captureProfileFromPage() {
    const controls = [...document.querySelectorAll('input, textarea, select, [role="combobox"], [contenteditable="true"]')];
    const fields = [];
    const seen = new Set();

    for (const control of controls) {
      const target = resolveFillTarget(control) || control;
      if (!target || seen.has(target)) continue;

      const type = detectFieldType(target);
      if (type === 'file') continue;

      if (type === 'radio') {
        const key = `radio:${target.name || target.id || 'group'}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const selected = getCheckedRadioValue(target);
        if (selected === null || selected === undefined || selected === '') continue;

        const selectors = buildFieldSelectors(target);
        if (!selectors.length) continue;

        fields.push({
          label: inferFieldLabel(target) || target.name || target.id || 'Radio',
          selectors,
          fieldType: 'radio',
          value: { mode: 'static', static: String(selected) },
          enabled: true,
        });
        continue;
      }

      seen.add(target);

      const value = readCurrentFieldValue(target, type);
      if (value === null || value === undefined || value === '') continue;

      const selectors = buildFieldSelectors(target);
      if (!selectors.length) continue;

      fields.push({
        label: inferFieldLabel(target) || target.name || target.id || humanizeFieldType(type),
        selectors,
        fieldType: type === 'combobox' ? 'auto' : type,
        value: { mode: 'static', static: value },
        enabled: true,
      });
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const profileId = `captured_${Date.now()}`;
    const host = location.hostname || 'page';

    return {
      fieldCount: fields.length,
      profile: {
        id: profileId,
        name: `Captured ${host} ${stamp}`,
        description: `Captured from ${location.href}`,
        fields,
      },
    };
  }

  function readCurrentFieldValue(element, type) {
    switch (type) {
      case 'checkbox':
        return !!element.checked;
      case 'select':
        return String(element.value || '').trim();
      case 'combobox':
        return getComboboxSelectedText(element) || String(element.value || '').trim();
      case 'contenteditable':
        return String(element.textContent || '').trim();
      default:
        return String(element.value || '').trim();
    }
  }

  function getCheckedRadioValue(element) {
    const group = element.name
      ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(element.name)}"]`)]
      : [element];
    const selected = group.find(r => r.checked);
    return selected ? selected.value : null;
  }

  function buildFieldSelectors(element) {
    const selectors = [];
    const add = (type, value) => {
      const v = String(value || '').trim();
      if (!v) return;
      if (selectors.some(s => s.type === type && s.value === v)) return;
      selectors.push({ type, value: v });
    };

    if (element.id) add('id', element.id);
    if (element.name) add('name', element.name);

    const label = inferFieldLabel(element);
    if (label) add('label-text', label);

    const ac = element.getAttribute ? element.getAttribute('autocomplete') : null;
    if (ac && ac !== 'off' && ac !== 'on' && ac !== 'stop') add('autocomplete', ac);

    const placeholder = element.getAttribute ? element.getAttribute('placeholder') : null;
    if (placeholder) add('placeholder', placeholder);

    const ariaLabel = element.getAttribute ? element.getAttribute('aria-label') : null;
    if (ariaLabel) add('aria-label', ariaLabel);

    return selectors.slice(0, 6);
  }

  function inferFieldLabel(element) {
    const labels = element.labels ? [...element.labels] : [];
    for (const label of labels) {
      const txt = normalizeLabelText(label.textContent || '');
      if (txt) return txt;
    }

    const labelledBy = element.getAttribute ? element.getAttribute('aria-labelledby') : '';
    if (labelledBy) {
      for (const id of labelledBy.split(/\s+/).filter(Boolean)) {
        const node = document.getElementById(id);
        const txt = normalizeLabelText(node?.textContent || '');
        if (txt) return txt;
      }
    }

    if (element.id) {
      const linked = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
      const txt = normalizeLabelText(linked?.textContent || '');
      if (txt) return txt;
    }

    const aria = element.getAttribute ? element.getAttribute('aria-label') : '';
    if (aria) return normalizeLabelText(aria);

    return '';
  }

  function normalizeLabelText(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .replace(/[\*:\u00A0]+/g, ' ')
      .trim();
  }

  function humanizeFieldType(type) {
    if (!type) return 'Field';
    return type.charAt(0).toUpperCase() + type.slice(1);
  }

  function isRequiredField(element) {
    if (!element) return false;

    if (element.required) return true;
    const ariaRequired = element.getAttribute('aria-required');
    if (ariaRequired && ariaRequired.toLowerCase() === 'true') return true;

    const nearest = element.closest('[aria-required="true"], [required]');
    if (nearest) return true;

    if (element.id) {
      const escapedId = CSS.escape(element.id);
      const label = document.querySelector(`label[for="${escapedId}"]`);
      if (label) {
        if (label.querySelector('.sv_q_required_text,[aria-label*="Mandatory" i],[aria-label*="required" i]')) {
          return true;
        }
        const labelText = (label.textContent || '').toLowerCase();
        if (labelText.includes('*') || labelText.includes('required') || labelText.includes('mandatory')) {
          return true;
        }
      }
    }

    const labeledBy = element.getAttribute('aria-labelledby');
    if (labeledBy) {
      const ids = labeledBy.split(/\s+/).filter(Boolean);
      for (const id of ids) {
        const lbl = document.getElementById(id);
        if (!lbl) continue;
        const txt = (lbl.textContent || '').toLowerCase();
        if (txt.includes('*') || txt.includes('required') || txt.includes('mandatory')) {
          return true;
        }
        if (lbl.querySelector('.sv_q_required_text,[aria-label*="Mandatory" i],[aria-label*="required" i]')) {
          return true;
        }
      }
    }

    return false;
  }

  // ─── Element Finder — tries selectors in order until one matches ──────────────

  function findElements(field) {
    for (const selector of (field.selectors || [])) {
      const result = queryBySelector(selector);
      if (result && result.length > 0) return result;
    }
    return [];
  }

  function queryBySelector(sel) {
    try {
      switch (sel.type) {

        case 'id': {
          const el = document.getElementById(sel.value);
          if (el) return toFillTargets([el]);
          const needle = String(sel.value || '').trim();
          const fallback = [...document.querySelectorAll('[id]')].filter(node =>
            isSafeIdentifierFallbackMatch(node.id, needle)
          );
          return toFillTargets(fallback);
        }

        case 'name': {
          const els = [...document.querySelectorAll(`[name="${CSS.escape(sel.value)}"]`)];
          if (els.length) return toFillTargets(els);
          const needle = String(sel.value || '').trim();
          const fallback = [...document.querySelectorAll('[name]')].filter(node =>
            isSafeIdentifierFallbackMatch(node.getAttribute('name') || '', needle)
          );
          return toFillTargets(fallback);
        }

        case 'css': {
          const els = [...document.querySelectorAll(sel.value)];
          return toFillTargets(els);
        }

        case 'xpath': {
          const snap = document.evaluate(
            sel.value, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null
          );
          const els = Array.from({ length: snap.snapshotLength }, (_, i) => snap.snapshotItem(i));
          return toFillTargets(els);
        }

        case 'label-text': {
          for (const label of document.querySelectorAll('label')) {
            if (label.textContent.trim().toLowerCase().includes(sel.value.toLowerCase())) {
              let target = label.htmlFor
                ? document.getElementById(label.htmlFor)
                : label.querySelector('input, select, textarea, [role="combobox"]');

              // Some component libraries link labels through aria-labelledby instead of for="...".
              if (!target && label.id) {
                const owner = document.querySelector(`[aria-labelledby~="${CSS.escape(label.id)}"]`);
                if (owner) {
                  target = owner.querySelector('input, select, textarea, [role="combobox"]') || owner;
                }
              }

              if (target) return toFillTargets([target]);
            }
          }
          return null;
        }

        case 'placeholder': {
          // Exact attribute contains first, then case-insensitive scan
          const escaped = sel.value.replace(/["\\]/g, '\\$&');
          let els = [...document.querySelectorAll(`[placeholder*="${escaped}"]`)];
          if (!els.length) {
            els = [...document.querySelectorAll('[placeholder]')].filter(el =>
              el.placeholder.toLowerCase().includes(sel.value.toLowerCase())
            );
          }
          return toFillTargets(els);
        }

        case 'aria-label': {
          const escaped = sel.value.replace(/["\\]/g, '\\$&');
          let els = [...document.querySelectorAll(`[aria-label*="${escaped}"]`)];
          if (!els.length) {
            els = [...document.querySelectorAll('[aria-label]')].filter(el =>
              el.getAttribute('aria-label').toLowerCase().includes(sel.value.toLowerCase())
            );
          }
          return toFillTargets(els);
        }

        case 'autocomplete': {
          const els = [...document.querySelectorAll(`[autocomplete="${CSS.escape(sel.value)}"]`)];
          return toFillTargets(els);
        }

        case 'data': {
          // sel.value format: "attr=value" or just "attr"
          const eqIdx = sel.value.indexOf('=');
          const attr  = eqIdx >= 0 ? sel.value.slice(0, eqIdx) : sel.value;
          const val   = eqIdx >= 0 ? sel.value.slice(eqIdx + 1) : null;
          const query = val ? `[data-${attr}="${val}"]` : `[data-${attr}]`;
          const els   = [...document.querySelectorAll(query)];
          return toFillTargets(els);
        }

        case 'title': {
          const els = [...document.querySelectorAll('[title]')].filter(el =>
            el.title.toLowerCase().includes(sel.value.toLowerCase())
          );
          return toFillTargets(els);
        }

        default:
          console.warn('[AutoFill] Unknown selector type:', sel.type);
          return null;
      }
    } catch (err) {
      console.warn('[AutoFill] Selector error:', sel, err);
      return null;
    }
  }

  function toFillTargets(nodes) {
    const seen = new Set();
    const out = [];

    for (const node of (nodes || [])) {
      const target = resolveFillTarget(node);
      if (!target || seen.has(target)) continue;
      seen.add(target);
      out.push(target);
    }

    return out.length ? out : null;
  }

  function resolveFillTarget(node) {
    if (!node || !node.tagName) return null;

    const tag = node.tagName.toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return node;
    if (node.getAttribute('role') === 'combobox') return node;
    if (node.getAttribute('role') === 'radio') return node;
    if (node.contentEditable === 'true') return node;

    return node.querySelector('input, select, textarea, [role="combobox"], [role="radio"], [contenteditable="true"]');
  }

  function isSafeIdentifierFallbackMatch(candidate, selectorValue) {
    const key = String(selectorValue || '').trim().toLowerCase();
    if (!key) return false;

    // Generic keys are too broad for fuzzy fallback and cause cross-field fills.
    const blocked = new Set(['name', 'value', 'text', 'input', 'field', 'select']);
    if (blocked.has(key)) return false;

    const src = String(candidate || '').trim().toLowerCase();
    if (!src) return false;
    if (src === key) return true;

    // Token-aware matching for camelCase, snake_case, kebab-case, and mixed IDs.
    const srcTokens = tokenizeIdentifier(src);
    const keyTokens = tokenizeIdentifier(key);
    if (!srcTokens.length || !keyTokens.length) return false;

    // If selector has multiple tokens (e.g., first_name), require all tokens to exist.
    return keyTokens.every(t => srcTokens.includes(t));
  }

  function tokenizeIdentifier(value) {
    return String(value || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  // ─── Field Type Detection ─────────────────────────────────────────────────────

  function detectFieldType(element) {
    const tag = element.tagName.toLowerCase();
    if (element.getAttribute('role') === 'combobox' || element.getAttribute('aria-haspopup') === 'listbox') {
      return 'combobox';
    }
    if (element.getAttribute('role') === 'radio') {
      return 'radio';
    }
    if (tag === 'select')   return 'select';
    if (tag === 'textarea') return 'textarea';
    if (element.contentEditable === 'true') return 'contenteditable';
    if (tag === 'input') {
      const t = (element.type || 'text').toLowerCase();
      if (t === 'radio')          return 'radio';
      if (t === 'checkbox')       return 'checkbox';
      if (t === 'date')           return 'date';
      if (t === 'time')           return 'time';
      if (t === 'datetime-local') return 'datetime-local';
      if (t === 'month')          return 'month';
      if (t === 'week')           return 'week';
      if (t === 'range')          return 'range';
      if (t === 'color')          return 'color';
      if (t === 'file')           return 'file';
      return 'text'; // text, email, tel, number, url, password, search, etc.
    }
    return 'text';
  }

  // ─── Empty Check ──────────────────────────────────────────────────────────────

  function isEmpty(element, fieldType) {
    switch (fieldType) {
      case 'checkbox': return !element.checked;
      case 'radio': {
        const name = element.name;
        if (!name) return !element.checked;
        const group = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)];
        return !group.some(r => r.checked);
      }
      case 'combobox': {
        if (element.value && element.value.trim() !== '') return false;
        const selected = getComboboxSelectedText(element);
        return !selected;
      }
      case 'select':          return !element.value || element.value === '';
      case 'contenteditable': return !element.textContent.trim();
      default:                return !element.value || element.value.trim() === '';
    }
  }

  // ─── Value Setter ─────────────────────────────────────────────────────────────

  async function setFieldValue(element, fieldType, value, valueConfig) {
    switch (fieldType) {
      case 'text':
      case 'textarea':
        setTextValue(element, value);
        break;

      case 'select':
        setSelectValue(element, value, valueConfig);
        break;

      case 'combobox':
        await setComboboxValue(element, value, valueConfig);
        break;

      case 'radio':
        setRadioValue(element, value);
        break;

      case 'checkbox':
        setCheckboxValue(element, value);
        break;

      case 'date':
        setTextValue(element, normalizeDate(value, 'date'));
        break;

      case 'time':
        setTextValue(element, normalizeDate(value, 'time'));
        break;

      case 'datetime-local':
        setTextValue(element, normalizeDate(value, 'datetime-local'));
        break;

      case 'month':
        setTextValue(element, normalizeDate(value, 'month'));
        break;

      case 'range':
        setTextValue(element, value);
        break;

      case 'color': {
        const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#4F46E5';
        setTextValue(element, hex);
        break;
      }

      case 'contenteditable':
        element.textContent = value;
        element.dispatchEvent(new Event('input',  { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        break;

      case 'file':
        // Cannot programmatically set file inputs (browser security)
        break;

      default:
        setTextValue(element, value);
    }
  }

  /**
   * Set text value with React / Vue / Angular compatibility.
   * Uses the native property setter to bypass framework caching, then
   * fires input + change events so the framework picks up the new value.
   */
  function setTextValue(element, value) {
    const nextValue = String(value ?? '');
    let proto;
    const tag = element.tagName;
    if (tag === 'TEXTAREA') proto = window.HTMLTextAreaElement.prototype;
    else if (tag === 'SELECT') proto = window.HTMLSelectElement.prototype;
    else proto = window.HTMLInputElement.prototype;

    // Use actual focus/blur where possible for controlled UI libs (e.g., Ant/React inputs).
    try { element.focus({ preventScroll: true }); } catch (_) {}

    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, nextValue);
    } else {
      element.value = nextValue;
    }
    element.setAttribute('value', nextValue);

    // Dispatch both Event and InputEvent for broader framework compatibility.
    element.dispatchEvent(new Event('input',  { bubbles: true }));
    try {
      element.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
    } catch (_) {}
    element.dispatchEvent(new Event('change', { bubbles: true }));
    try { element.blur(); } catch (_) {}
    element.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function setSelectValue(element, value, valueConfig) {
    const options = [...element.options];
    const wanted = String(value ?? '').trim();
    const wantedChoices = expandWantedValues(wanted);

    if (!wanted && !(valueConfig && valueConfig.mode === 'dynamic')) {
      return;
    }

    // Match by option.value exact → case-insensitive → option.text exact → partial
    const matchers = [
      o => wantedChoices.includes(o.value),
      o => wantedChoices.includes(o.value.toLowerCase()),
      o => wantedChoices.includes(o.text.trim()),
      o => wantedChoices.some(choice => o.text.trim().toLowerCase().includes(choice.toLowerCase())),
    ];

    let matched = null;
    for (const test of matchers) {
      matched = options.find(test);
      if (matched) break;
    }

    if (matched) {
      setTextValue(element, matched.value);
    } else if (valueConfig && valueConfig.mode === 'dynamic') {
      // For dynamic mode with no match, pick a random non-empty option
      const nonEmpty = options.filter(o => o.value && o.value !== '');
      if (nonEmpty.length) setTextValue(element, pick(nonEmpty).value);
    }
  }

  async function setComboboxValue(element, value, valueConfig) {
    const wanted = String(value ?? '').trim();
    const wantedChoices = expandWantedValues(wanted);
    if (!wanted && !(valueConfig && valueConfig.mode === 'dynamic')) return;

    const trigger = getComboboxTrigger(element);
    if (!trigger) return;

    openCombobox(trigger, element);

    const options = await waitForComboboxOptions(element, 30);
    if (!options.length) return;

    let target = findOptionByText(options, wantedChoices);
    if (!target && valueConfig && valueConfig.mode === 'dynamic') {
      const enabled = options.filter(o => !isOptionDisabled(o));
      if (enabled.length) target = pick(enabled);
    }

    if (!target) return;

    const option = target.closest('.ant-select-item-option,[role="option"]') || target;
    try { option.scrollIntoView({ block: 'nearest' }); } catch (_) {}
    const content = option.querySelector('.ant-select-item-option-content') || option;
    dispatchMouseSequence(content);
    dispatchMouseSequence(option);
    try { content.click(); } catch (_) {}
    try { option.click(); } catch (_) {}
    await nextFrame();
    await nextFrame();
    try { element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } catch (_) {}

    element.dispatchEvent(new Event('input',  { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function getComboboxTrigger(element) {
    return element.closest('.ant-select') || element.closest('[role="combobox"]') || element;
  }

  function openCombobox(trigger, element) {
    dispatchMouseSequence(trigger);
    if (element.getAttribute('aria-expanded') !== 'true') {
      try { element.focus({ preventScroll: true }); } catch (_) {}
      try { element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); } catch (_) {}
    }
  }

  function dispatchMouseSequence(node) {
    const events = ['mouseover', 'mousemove', 'mousedown', 'mouseup', 'click'];
    for (const type of events) {
      try {
        node.dispatchEvent(new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          view: window,
          buttons: 1,
        }));
      } catch (_) {}
    }
    try { node.click(); } catch (_) {}
  }

  async function waitForComboboxOptions(element, maxTries = 10) {
    for (let i = 0; i < maxTries; i++) {
      const options = getVisibleComboboxOptions(element);
      if (options.length) return options;
      await nextFrame();
    }
    return getVisibleComboboxOptions(element);
  }

  function nextFrame() {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
  }

  function getVisibleComboboxOptions(element) {
    const controlsId = element?.getAttribute('aria-controls') || element?.getAttribute('aria-owns');
    let roots = [];

    if (controlsId) {
      const listRoot = document.getElementById(controlsId);
      if (listRoot) roots.push(listRoot);
    }

    if (!roots.length) {
      const popup = element?.closest('.ant-select')?.getAttribute('aria-controls');
      if (popup) {
        const root = document.getElementById(popup);
        if (root) roots.push(root);
      }
    }

    const scoped = roots.flatMap(root => [...root.querySelectorAll('.ant-select-item-option, [role="option"]')]);
    const all = scoped.length ? scoped : [...document.querySelectorAll('.ant-select-item-option, [role="option"]')];
    const options = all.filter(opt => {
      if (opt.getAttribute('aria-hidden') === 'true') return false;
      const txt = getOptionText(opt);
      return !!txt;
    });

    const deduped = [];
    const seen = new Set();
    for (const opt of options) {
      const key = (getOptionText(opt) || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(opt);
    }
    return deduped;
  }

  function findOptionByText(options, wanted) {
    const values = expandWantedValues(wanted).map(v => v.toLowerCase());
    if (!values.length) return null;

    return (
      options.find(o => values.includes(getOptionText(o).toLowerCase())) ||
      options.find(o => values.some(v => getOptionText(o).toLowerCase().includes(v)))
    );
  }

  function getOptionText(optionEl) {
    const content = optionEl.querySelector('.ant-select-item-option-content');
    const text = content ? content.textContent : optionEl.textContent;
    return (text || '').trim();
  }

  function isOptionDisabled(optionEl) {
    return optionEl.getAttribute('aria-disabled') === 'true' ||
           optionEl.classList.contains('ant-select-item-option-disabled');
  }

  function expandWantedValues(wanted) {
    const seeds = Array.isArray(wanted) ? wanted : [wanted];
    const aliases = [];

    for (const seed of seeds) {
      const base = String(seed ?? '').trim();
      if (!base) continue;

      aliases.push(base);
      const upper = base.toUpperCase();
      const lower = base.toLowerCase();
      if (upper !== base) aliases.push(upper);
      if (lower !== base) aliases.push(lower);

      const usStateName = US_STATE_CODES[upper];
      if (usStateName) {
        aliases.push(usStateName, usStateName.toLowerCase());
      }
      const usStateCode = US_STATE_NAMES[lower];
      if (usStateCode) {
        aliases.push(usStateCode, usStateCode.toLowerCase());
      }

      const auStateName = AU_STATE_CODES[upper];
      if (auStateName) {
        aliases.push(auStateName, auStateName.toLowerCase());
      }
      const auStateCode = AU_STATE_NAMES[lower];
      if (auStateCode) {
        aliases.push(auStateCode, auStateCode.toLowerCase());
      }
    }

    return [...new Set(aliases.filter(Boolean).map(v => String(v).trim()).filter(Boolean))];
  }

  const US_STATE_CODES = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
    CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho',
    IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
    ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
    MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
    NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
    OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
    TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
  };

  const US_STATE_NAMES = Object.fromEntries(
    Object.entries(US_STATE_CODES).map(([code, name]) => [name.toLowerCase(), code])
  );

  const AU_STATE_CODES = {
    NSW: 'New South Wales',
    QLD: 'Queensland',
    SA: 'South Australia',
    TAS: 'Tasmania',
    VIC: 'Victoria',
    WA: 'Western Australia',
    ACT: 'Australian Capital Territory',
    NT: 'Northern Territory',
  };

  const AU_STATE_NAMES = Object.fromEntries(
    Object.entries(AU_STATE_CODES).map(([code, name]) => [name.toLowerCase(), code])
  );

  function getComboboxSelectedText(element) {
    const container = element.closest('.ant-select') || element.closest('[aria-labelledby]');
    if (!container) return '';

    const item = container.querySelector('.ant-select-selection-item');
    if (item && item.textContent) return item.textContent.trim();

    return '';
  }

  function setRadioValue(element, value) {
    const wanted = String(value ?? '').trim();
    const aliases = expandWantedValues(wanted).map(v => v.toLowerCase());
    const group = getRadioGroup(element);
    if (!group.length) return;

    let target =
      group.find(r => aliases.includes((readRadioValue(r) || '').toLowerCase())) ||
      group.find(r => aliases.includes((readRadioLabel(r) || '').toLowerCase())) ||
      group.find(r => aliases.some(v => (readRadioLabel(r) || '').toLowerCase().includes(v)));

    if (!target) return;

    if (target.tagName && target.tagName.toLowerCase() === 'input') {
      setCheckedValue(target, true);
      target.dispatchEvent(new Event('change', { bubbles: true }));
      target.dispatchEvent(new Event('input',  { bubbles: true }));
      try { target.click(); } catch (_) {}
      return;
    }

    // ARIA radios (React custom components)
    try { target.focus({ preventScroll: true }); } catch (_) {}
    dispatchMouseSequence(target);
    target.dispatchEvent(new Event('change', { bubbles: true }));
    target.dispatchEvent(new Event('input',  { bubbles: true }));
    try { target.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true })); } catch (_) {}
    try { target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } catch (_) {}
  }

  function getRadioGroup(element) {
    const role = element.getAttribute && element.getAttribute('role');
    if (role === 'radio') {
      const radioGroup = element.closest('[role="radiogroup"]');
      return radioGroup
        ? [...radioGroup.querySelectorAll('[role="radio"]')]
        : [element, ...document.querySelectorAll('[role="radio"]')];
    }

    const name = element.name;
    if (name) {
      return [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)];
    }

    const scope = element.closest('[role="radiogroup"], fieldset, form') || document;
    return [...scope.querySelectorAll('input[type="radio"], [role="radio"]')];
  }

  function readRadioValue(el) {
    if (!el) return '';
    if (el.tagName && el.tagName.toLowerCase() === 'input') return el.value || '';
    return el.getAttribute('data-value') || el.getAttribute('value') || el.getAttribute('aria-label') || '';
  }

  function readRadioLabel(el) {
    if (!el) return '';
    const direct = inferFieldLabel(el);
    if (direct) return direct;

    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) return normalizeLabelText(lbl.textContent || '');
    }

    return normalizeLabelText(el.textContent || el.getAttribute('aria-label') || '');
  }

  function setCheckboxValue(element, value) {
    const normalized = String(value ?? '').trim().toLowerCase();
    const checked = value === true || normalized === 'true' || normalized === '1'
                 || normalized === 'on'  || normalized === 'yes'  || normalized === 'checked';
    if (element.checked !== checked) {
      setCheckedValue(element, checked);
      element.dispatchEvent(new Event('change', { bubbles: true }));
      element.dispatchEvent(new Event('input',  { bubbles: true }));
    }
  }

  function setCheckedValue(element, checked) {
    const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'checked');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, checked);
    } else {
      element.checked = checked;
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  /** Normalize a value string to the format required by a date input type */
  function normalizeDate(value, type) {
    let d = new Date(value);
    if (isNaN(d.getTime())) d = new Date(); // fallback to today

    const p  = (n) => String(n).padStart(2, '0');
    const YYYY = d.getFullYear();
    const MM   = p(d.getMonth() + 1);
    const DD   = p(d.getDate());
    const hh   = p(d.getHours());
    const mm   = p(d.getMinutes());

    switch (type) {
      case 'date':           return `${YYYY}-${MM}-${DD}`;
      case 'time':           return `${hh}:${mm}`;
      case 'datetime-local': return `${YYYY}-${MM}-${DD}T${hh}:${mm}`;
      case 'month':          return `${YYYY}-${MM}`;
      default:               return value;
    }
  }

  function applyTransform(element, transform) {
    if (!element.value) return;
    const m = {
      uppercase:  v => v.toUpperCase(),
      lowercase:  v => v.toLowerCase(),
      capitalize: v => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase(),
    };
    if (m[transform]) setTextValue(element, m[transform](element.value));
  }

  // Helper used inside setSelectValue (mirrors FakerData's pick)
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

})();
