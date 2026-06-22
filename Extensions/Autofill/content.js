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
      try {
        const result = fillForm(message.profile, message.mode);
        sendResponse({ success: true, filled: result.filled, skipped: result.skipped });
      } catch (err) {
        console.error('[AutoFill] Fill error:', err);
        sendResponse({ success: false, error: err.message });
      }
    } else if (message.action === 'ping') {
      sendResponse({ alive: true });
    }
    return true; // keep message channel open
  });

  // ─── Main Fill Function ───────────────────────────────────────────────────────

  function fillForm(profile, mode = 'missing') {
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

        if (mode === 'missing' && !isEmpty(element, detectedType)) { skipped++; continue; }

        try {
          setFieldValue(element, detectedType, resolvedValue, field.value);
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
          return el ? [el] : null;
        }

        case 'name': {
          const els = [...document.querySelectorAll(`[name="${CSS.escape(sel.value)}"]`)];
          return els.length ? els : null;
        }

        case 'css': {
          const els = [...document.querySelectorAll(sel.value)];
          return els.length ? els : null;
        }

        case 'xpath': {
          const snap = document.evaluate(
            sel.value, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null
          );
          const els = Array.from({ length: snap.snapshotLength }, (_, i) => snap.snapshotItem(i));
          return els.length ? els : null;
        }

        case 'label-text': {
          for (const label of document.querySelectorAll('label')) {
            if (label.textContent.trim().toLowerCase().includes(sel.value.toLowerCase())) {
              const target = label.htmlFor
                ? document.getElementById(label.htmlFor)
                : label.querySelector('input, select, textarea');
              if (target) return [target];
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
          return els.length ? els : null;
        }

        case 'aria-label': {
          const escaped = sel.value.replace(/["\\]/g, '\\$&');
          let els = [...document.querySelectorAll(`[aria-label*="${escaped}"]`)];
          if (!els.length) {
            els = [...document.querySelectorAll('[aria-label]')].filter(el =>
              el.getAttribute('aria-label').toLowerCase().includes(sel.value.toLowerCase())
            );
          }
          return els.length ? els : null;
        }

        case 'autocomplete': {
          const els = [...document.querySelectorAll(`[autocomplete="${CSS.escape(sel.value)}"]`)];
          return els.length ? els : null;
        }

        case 'data': {
          // sel.value format: "attr=value" or just "attr"
          const eqIdx = sel.value.indexOf('=');
          const attr  = eqIdx >= 0 ? sel.value.slice(0, eqIdx) : sel.value;
          const val   = eqIdx >= 0 ? sel.value.slice(eqIdx + 1) : null;
          const query = val ? `[data-${attr}="${val}"]` : `[data-${attr}]`;
          const els   = [...document.querySelectorAll(query)];
          return els.length ? els : null;
        }

        case 'title': {
          const els = [...document.querySelectorAll('[title]')].filter(el =>
            el.title.toLowerCase().includes(sel.value.toLowerCase())
          );
          return els.length ? els : null;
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

  // ─── Field Type Detection ─────────────────────────────────────────────────────

  function detectFieldType(element) {
    const tag = element.tagName.toLowerCase();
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
      case 'checkbox': return false; // always re-evaluate checkboxes in fill-all only
      case 'radio': {
        const name = element.name;
        if (!name) return !element.checked;
        const group = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)];
        return !group.some(r => r.checked);
      }
      case 'select':          return !element.value || element.value === '';
      case 'contenteditable': return !element.textContent.trim();
      default:                return !element.value || element.value.trim() === '';
    }
  }

  // ─── Value Setter ─────────────────────────────────────────────────────────────

  function setFieldValue(element, fieldType, value, valueConfig) {
    switch (fieldType) {
      case 'text':
      case 'textarea':
        setTextValue(element, value);
        break;

      case 'select':
        setSelectValue(element, value, valueConfig);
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
    let proto;
    const tag = element.tagName;
    if (tag === 'TEXTAREA') proto = window.HTMLTextAreaElement.prototype;
    else if (tag === 'SELECT') proto = window.HTMLSelectElement.prototype;
    else proto = window.HTMLInputElement.prototype;

    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }

    element.dispatchEvent(new Event('focus',  { bubbles: true }));
    element.dispatchEvent(new InputEvent('input',  { bubbles: true, data: value }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur',   { bubbles: true }));
  }

  function setSelectValue(element, value, valueConfig) {
    const options = [...element.options];

    // Match by option.value exact → case-insensitive → option.text exact → partial
    const matchers = [
      o => o.value === value,
      o => o.value.toLowerCase() === value.toLowerCase(),
      o => o.text.trim() === value,
      o => o.text.trim().toLowerCase().includes(value.toLowerCase()),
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

  function setRadioValue(element, value) {
    const name  = element.name;
    const group = name
      ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)]
      : [element];

    // Match by value exact → case-insensitive → label text
    let target =
      group.find(r => r.value === value) ||
      group.find(r => r.value.toLowerCase() === value.toLowerCase()) ||
      group.find(r => [...(r.labels || [])].some(l =>
        l.textContent.trim().toLowerCase() === value.toLowerCase()
      ));

    if (target) {
      target.checked = true;
      target.dispatchEvent(new Event('change', { bubbles: true }));
      target.dispatchEvent(new Event('input',  { bubbles: true }));
      // click() for React synthetic events
      try { target.click(); } catch (_) {}
    }
  }

  function setCheckboxValue(element, value) {
    const checked = value === true || value === 'true' || value === '1'
                 || value === 'on'  || value === 'yes'  || value === 'checked';
    if (element.checked !== checked) {
      element.checked = checked;
      element.dispatchEvent(new Event('change', { bubbles: true }));
      element.dispatchEvent(new Event('input',  { bubbles: true }));
      try { element.click(); } catch (_) {}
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
