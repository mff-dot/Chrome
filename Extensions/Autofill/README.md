# AutoFill Pro — Chrome Extension

A smart form autofill extension with multiple profiles, static and dynamic fake data generation, and comprehensive selector fallback strategies.

---

## Installation (local)

1. **Generate icons** (run once):
   ```bash
   node icons/generate_icons.js
   ```

2. Open Chrome and navigate to `chrome://extensions/`

3. Enable **Developer mode** (top-right toggle)

4. Click **Load unpacked** and select the `Autofill/` folder

5. The extension icon will appear in the toolbar. Click it to open the popup.

---

## How it Works

### Popup
- **Select a profile** from the dropdown
- **Fill Missing** — fills only empty form fields
- **Fill All** — overwrites all matching fields
- **⚙ / Manage Profiles** — opens the profile manager

### Profile Manager (`options.html`)
- Create, edit, and delete profiles
- Add/edit/reorder/toggle fields visually
- Switch between **Visual** and **JSON** editor modes
- Import and export profiles as `.json` files

---

## Profile JSON Format

Profiles are stored in `chrome.storage.local`. You can edit them directly in the JSON view.

```json
{
  "id": "my-profile",
  "name": "My Profile",
  "description": "Optional description",
  "fields": [
    {
      "label": "First Name",
      "fieldType": "auto",
      "enabled": true,
      "selectors": [
        { "type": "id",           "value": "firstName"   },
        { "type": "name",         "value": "first_name"  },
        { "type": "autocomplete", "value": "given-name"  },
        { "type": "placeholder",  "value": "First Name"  },
        { "type": "label-text",   "value": "First Name"  }
      ],
      "value": {
        "mode": "dynamic",
        "generator": "person.firstName"
      }
    }
  ]
}
```

---

## Value Modes

| Mode | Description | Example |
|------|-------------|---------|
| `static` | Fixed value | `{ "mode": "static", "static": "John" }` |
| `dynamic` | Fake data generator | `{ "mode": "dynamic", "generator": "person.firstName" }` |
| `template` | Mix generators and text | `{ "mode": "template", "template": "{{person.firstName}} {{person.lastName}}" }` |
| `pick` | Random from list | `{ "mode": "pick", "options": ["A", "B", "C"] }` |

---

## Selector Types

Selectors are tried **in order** — the first one that finds an element is used.

| Type | Matches by | Example value |
|------|-----------|---------------|
| `id` | `document.getElementById` | `"firstName"` |
| `name` | `[name="..."]` attribute | `"first_name"` |
| `css` | Any CSS selector | `"input[type='email']"` |
| `xpath` | XPath expression | `"//input[@data-field='email']"` |
| `label-text` | Label containing text | `"Email Address"` |
| `placeholder` | Placeholder contains text | `"Enter your email"` |
| `aria-label` | `aria-label` contains text | `"Email"` |
| `autocomplete` | `autocomplete` attribute | `"email"` |
| `data` | `data-*` attribute | `"field=email"` or just `"email"` |
| `title` | `title` attribute contains text | `"Phone number"` |

---

## Field Types

| Value | Description |
|-------|-------------|
| `auto` | Auto-detected from the element |
| `text` | `<input>` (text, email, tel, number, url, password, …) |
| `textarea` | `<textarea>` |
| `select` | `<select>` dropdown — matched by value OR visible text |
| `radio` | Radio button group — matched by value or label |
| `checkbox` | Checkbox — `true`/`false`/`"yes"`/`"1"` |
| `date` | `<input type="date">` — value should be `YYYY-MM-DD` |
| `time` | `<input type="time">` — value should be `HH:MM` |
| `datetime-local` | `<input type="datetime-local">` |
| `color` | `<input type="color">` — value should be `#rrggbb` |

---

## Available Generators

### 👤 Person
`person.firstName` `person.firstNameMale` `person.firstNameFemale`
`person.lastName` `person.fullName` `person.prefix` `person.suffix`
`person.gender` `person.genderShort` `person.age`

### 🌐 Internet
`internet.email` `internet.username` `internet.password`
`internet.url` `internet.domain` `internet.ipv4`

### 📞 Phone
`phone.number` `phone.e164` `phone.digits`

### 🏠 Address
`address.street` `address.streetName` `address.streetNumber`
`address.city` `address.state` `address.stateCode`
`address.zip` `address.zipPlus4` `address.country` `address.countryCode`
`address.latitude` `address.longitude`

### 🏢 Company
`company.name` `company.industry` `company.department`
`company.jobTitle` `company.ein`

### 💳 Finance
`finance.creditCardNumber` `finance.creditCardExpiry`
`finance.creditCardCVV` `finance.iban`

### 📅 Date
`date.past` `date.future` `date.birthday` `date.recent` `date.formatted`

Generator params example:
```json
{ "mode": "dynamic", "generator": "date.birthday", "params": { "minAge": 21, "maxAge": 40 } }
{ "mode": "dynamic", "generator": "date.formatted", "params": { "format": "MM/DD/YYYY" } }
{ "mode": "dynamic", "generator": "number.int", "params": { "min": 1, "max": 100 } }
```

### 🔢 Number
`number.int` `number.float` `number.percent`

### 📝 Lorem
`lorem.word` `lorem.words` `lorem.sentence` `lorem.paragraph`

### 🎨 Color
`color.hex` `color.rgb` `color.name`

---

## Transform (optional)

Apply a text transformation after the value is generated:

```json
{ "transform": "uppercase" }
{ "transform": "lowercase" }
{ "transform": "capitalize" }
```

---

## React / Vue / Angular Compatibility

The extension uses native property setters + dispatches `input`, `change`, `focus`, and `blur` events so framework-controlled inputs are updated correctly.
