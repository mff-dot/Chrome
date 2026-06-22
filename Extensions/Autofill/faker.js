/**
 * faker.js — Lightweight fake data generator for AutoFill Pro
 * Exposed as global `FakerData` for use in content scripts.
 */
// eslint-disable-next-line no-var
var FakerData = (() => {
  'use strict';

  // ─── Utilities ───────────────────────────────────────────────────────────────

  const rand    = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick    = (arr) => arr[rand(0, arr.length - 1)];
  const pickN   = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n);
  const pad     = (n, len = 2) => String(n).padStart(len, '0');

  // ─── Data Sets ───────────────────────────────────────────────────────────────

  const D = {
    firstNamesMale: [
      'James','John','Robert','Michael','William','David','Richard','Joseph',
      'Thomas','Charles','Christopher','Daniel','Matthew','Anthony','Mark',
      'Donald','Steven','Paul','Andrew','Joshua','Kenneth','Kevin','Brian',
      'George','Timothy','Ronald','Edward','Jason','Jeffrey','Ryan','Jacob',
      'Gary','Nicholas','Eric','Jonathan','Stephen','Larry','Justin','Scott',
      'Brandon','Raymond','Frank','Gregory','Samuel','Benjamin','Patrick',
      'Jack','Dennis','Jerry','Alexander'
    ],
    firstNamesFemale: [
      'Mary','Patricia','Jennifer','Linda','Barbara','Elizabeth','Susan',
      'Jessica','Sarah','Karen','Lisa','Nancy','Betty','Margaret','Sandra',
      'Ashley','Dorothy','Kimberly','Emily','Donna','Michelle','Carol',
      'Amanda','Melissa','Deborah','Stephanie','Rebecca','Sharon','Laura',
      'Cynthia','Kathleen','Amy','Angela','Shirley','Anna','Brenda',
      'Pamela','Emma','Nicole','Helen','Samantha','Katherine','Christine',
      'Debra','Rachel','Carolyn','Janet','Catherine','Maria','Olivia'
    ],
    lastNames: [
      'Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis',
      'Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson',
      'Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson',
      'White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker',
      'Young','Allen','King','Wright','Scott','Torres','Nguyen','Hill',
      'Flores','Green','Adams','Nelson','Baker','Hall','Rivera','Campbell',
      'Mitchell','Carter','Roberts'
    ],
    streetNames: [
      'Main','Oak','Maple','Cedar','Pine','Elm','Washington','Park','Lake',
      'Hill','Sunset','Riverside','Meadow','Forest','Highland','Valley',
      'Spring','Willow','Church','Lincoln'
    ],
    streetTypes: ['St','Ave','Blvd','Rd','Dr','Ct','Ln','Way','Pl','Terrace'],
    cities: [
      'New York','Los Angeles','Chicago','Houston','Phoenix','Philadelphia',
      'San Antonio','San Diego','Dallas','San Jose','Austin','Jacksonville',
      'Fort Worth','Columbus','Indianapolis','Charlotte','San Francisco',
      'Seattle','Denver','Nashville','Portland','Las Vegas','Memphis',
      'Louisville','Baltimore','Milwaukee','Albuquerque','Tucson','Fresno','Atlanta'
    ],
    states: [
      {name:'Alabama',code:'AL'},{name:'Alaska',code:'AK'},{name:'Arizona',code:'AZ'},
      {name:'Arkansas',code:'AR'},{name:'California',code:'CA'},{name:'Colorado',code:'CO'},
      {name:'Connecticut',code:'CT'},{name:'Delaware',code:'DE'},{name:'Florida',code:'FL'},
      {name:'Georgia',code:'GA'},{name:'Hawaii',code:'HI'},{name:'Idaho',code:'ID'},
      {name:'Illinois',code:'IL'},{name:'Indiana',code:'IN'},{name:'Iowa',code:'IA'},
      {name:'Kansas',code:'KS'},{name:'Kentucky',code:'KY'},{name:'Louisiana',code:'LA'},
      {name:'Maine',code:'ME'},{name:'Maryland',code:'MD'},{name:'Massachusetts',code:'MA'},
      {name:'Michigan',code:'MI'},{name:'Minnesota',code:'MN'},{name:'Mississippi',code:'MS'},
      {name:'Missouri',code:'MO'},{name:'Montana',code:'MT'},{name:'Nebraska',code:'NE'},
      {name:'Nevada',code:'NV'},{name:'New Hampshire',code:'NH'},{name:'New Jersey',code:'NJ'},
      {name:'New Mexico',code:'NM'},{name:'New York',code:'NY'},{name:'North Carolina',code:'NC'},
      {name:'North Dakota',code:'ND'},{name:'Ohio',code:'OH'},{name:'Oklahoma',code:'OK'},
      {name:'Oregon',code:'OR'},{name:'Pennsylvania',code:'PA'},{name:'Rhode Island',code:'RI'},
      {name:'South Carolina',code:'SC'},{name:'South Dakota',code:'SD'},{name:'Tennessee',code:'TN'},
      {name:'Texas',code:'TX'},{name:'Utah',code:'UT'},{name:'Vermont',code:'VT'},
      {name:'Virginia',code:'VA'},{name:'Washington',code:'WA'},{name:'West Virginia',code:'WV'},
      {name:'Wisconsin',code:'WI'},{name:'Wyoming',code:'WY'}
    ],
    countries: [
      {name:'United States',code:'US'},{name:'United Kingdom',code:'GB'},
      {name:'Canada',code:'CA'},{name:'Australia',code:'AU'},{name:'Germany',code:'DE'},
      {name:'France',code:'FR'},{name:'Japan',code:'JP'},{name:'China',code:'CN'},
      {name:'India',code:'IN'},{name:'Brazil',code:'BR'},{name:'Mexico',code:'MX'},
      {name:'Italy',code:'IT'},{name:'Spain',code:'ES'},{name:'Netherlands',code:'NL'},
      {name:'Sweden',code:'SE'},{name:'Norway',code:'NO'},{name:'Denmark',code:'DK'},
      {name:'Finland',code:'FI'},{name:'Switzerland',code:'CH'},{name:'New Zealand',code:'NZ'}
    ],
    companies: [
      'Acme Corp','Globex','Initech','Umbrella Corp','Hooli','Pied Piper',
      'Dunder Mifflin','Stark Industries','Wayne Enterprises','Oscorp',
      'Aperture Science','Black Mesa','Massive Dynamic','Cyberdyne Systems',
      'Prestige Worldwide','Bluth Company','Sterling Cooper','Vandelay Industries',
      'Soylent Corp','Weyland Corp'
    ],
    industries: [
      'Technology','Healthcare','Finance','Retail','Manufacturing',
      'Education','Real Estate','Transportation','Energy','Media'
    ],
    departments: [
      'Engineering','Marketing','Sales','Human Resources','Finance',
      'Operations','Product','Design','Legal','Customer Success'
    ],
    jobTitles: [
      'Software Engineer','Product Manager','Data Analyst','UX Designer',
      'Marketing Manager','Sales Representative','Account Executive',
      'Business Analyst','Project Manager','DevOps Engineer',
      'Frontend Developer','Backend Developer','Full Stack Developer',
      'Data Scientist','Machine Learning Engineer','Security Engineer',
      'Technical Writer','QA Engineer','Scrum Master','CTO'
    ],
    emailDomains: [
      'gmail.com','yahoo.com','hotmail.com','outlook.com','icloud.com',
      'protonmail.com','mail.com','zoho.com','yandex.com','aol.com'
    ],
    tlds: ['.com','.net','.org','.io','.co','.app','.dev'],
    loremWords: [
      'lorem','ipsum','dolor','sit','amet','consectetur','adipiscing','elit',
      'sed','do','eiusmod','tempor','incididunt','ut','labore','et','dolore',
      'magna','aliqua','enim','ad','minim','veniam','quis','nostrud',
      'exercitation','ullamco','laboris','nisi','aliquip','commodo',
      'consequat','duis','aute','irure','reprehenderit','voluptate','velit',
      'esse','cillum','fugiat','nulla','pariatur','excepteur','sint',
      'occaecat','cupidatat','non','proident','sunt','culpa','qui',
      'officia','deserunt','mollit','anim','id','est','laborum'
    ],
    colorNames: [
      'red','blue','green','yellow','orange','purple','pink',
      'brown','black','white','gray','cyan','magenta','lime','indigo'
    ]
  };

  // All first names combined
  const allFirstNames = [...D.firstNamesMale, ...D.firstNamesFemale];

  // ─── Generators ──────────────────────────────────────────────────────────────

  const generators = {
    // Person
    'person.firstName':       () => pick(allFirstNames),
    'person.firstNameMale':   () => pick(D.firstNamesMale),
    'person.firstNameFemale': () => pick(D.firstNamesFemale),
    'person.lastName':        () => pick(D.lastNames),
    'person.fullName':        () => `${pick(allFirstNames)} ${pick(D.lastNames)}`,
    'person.prefix':          () => pick(['Mr.','Mrs.','Ms.','Dr.','Prof.']),
    'person.suffix':          () => pick(['Jr.','Sr.','II','III','PhD','MD']),
    'person.gender':          () => pick(['Male','Female','Non-binary','Prefer not to say']),
    'person.genderShort':     () => pick(['M','F']),
    'person.age':             (p = {}) => String(rand(p.min || 18, p.max || 65)),

    // Internet
    'internet.email': () => {
      const first = pick(allFirstNames).toLowerCase();
      const last  = pick(D.lastNames).toLowerCase();
      const sep   = pick(['', '.', '_', '-']);
      return `${first}${sep}${last}${rand(1, 99)}@${pick(D.emailDomains)}`;
    },
    'internet.username': () => {
      return `${pick(allFirstNames).toLowerCase()}${rand(10, 9999)}`;
    },
    'internet.password': (p = {}) => {
      const len   = p.length || rand(10, 16);
      const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
      return Array.from({ length: len }, () => chars[rand(0, chars.length - 1)]).join('');
    },
    'internet.url': () => `https://www.${pick(D.loremWords)}${pick(D.loremWords)}${pick(D.tlds)}`,
    'internet.domain': () => `${pick(D.loremWords)}${pick(D.tlds)}`,
    'internet.ipv4': () => `${rand(1,255)}.${rand(0,255)}.${rand(0,255)}.${rand(1,254)}`,

    // Phone
    'phone.number':  () => `(${rand(200,999)}) ${rand(200,999)}-${pad(rand(0,9999), 4)}`,
    'phone.e164':    () => `+1${rand(200,999)}${rand(200,999)}${pad(rand(0,9999), 4)}`,
    'phone.digits':  () => `${rand(200,999)}${rand(200,999)}${pad(rand(0,9999), 4)}`,

    // Address
    'address.street':       () => `${rand(1,9999)} ${pick(D.streetNames)} ${pick(D.streetTypes)}`,
    'address.streetName':   () => `${pick(D.streetNames)} ${pick(D.streetTypes)}`,
    'address.streetNumber': () => String(rand(1, 9999)),
    'address.city':         () => pick(D.cities),
    'address.state':        () => pick(D.states).name,
    'address.stateCode':    () => pick(D.states).code,
    'address.zip':          () => pad(rand(10000, 99999), 5),
    'address.zipPlus4':     () => `${pad(rand(10000,99999),5)}-${pad(rand(1000,9999),4)}`,
    'address.country':      () => pick(D.countries).name,
    'address.countryCode':  () => pick(D.countries).code,
    'address.latitude':     () => (Math.random() * 180 - 90).toFixed(6),
    'address.longitude':    () => (Math.random() * 360 - 180).toFixed(6),

    // Company
    'company.name':       () => pick(D.companies),
    'company.industry':   () => pick(D.industries),
    'company.department': () => pick(D.departments),
    'company.jobTitle':   () => pick(D.jobTitles),
    'company.ein':        () => `${pad(rand(10,99),2)}-${pad(rand(1000000,9999999),7)}`,

    // Finance
    'finance.creditCardNumber': () => {
      // Luhn-valid Visa
      let num = '4';
      for (let i = 0; i < 14; i++) num += rand(0, 9);
      const digits = num.split('').map(Number);
      let sum = 0;
      for (let i = digits.length - 1; i >= 0; i--) {
        let d = digits[i];
        if ((digits.length - i) % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
        sum += d;
      }
      return num + ((10 - (sum % 10)) % 10);
    },
    'finance.creditCardExpiry': () => {
      const m = pad(rand(1, 12));
      const y = (new Date().getFullYear() + rand(1, 5)).toString().slice(-2);
      return `${m}/${y}`;
    },
    'finance.creditCardCVV': () => pad(rand(0, 999), 3),
    'finance.iban': () => {
      const cc = pick(['DE','GB','FR','NL','SE']);
      const check = pad(rand(10,99), 2);
      const bban  = Array.from({length:18}, () => rand(0,9)).join('');
      return `${cc}${check}${bban}`;
    },

    // Date
    'date.past': (p = {}) => {
      const d = new Date();
      d.setFullYear(d.getFullYear() - rand(0, p.years || 5));
      d.setMonth(rand(0, 11)); d.setDate(rand(1, 28));
      return d.toISOString().split('T')[0];
    },
    'date.future': (p = {}) => {
      const d = new Date();
      d.setFullYear(d.getFullYear() + rand(1, p.years || 5));
      d.setMonth(rand(0, 11)); d.setDate(rand(1, 28));
      return d.toISOString().split('T')[0];
    },
    'date.birthday': (p = {}) => {
      const d = new Date();
      d.setFullYear(d.getFullYear() - rand(p.minAge || 18, p.maxAge || 65));
      d.setMonth(rand(0, 11)); d.setDate(rand(1, 28));
      return d.toISOString().split('T')[0];
    },
    'date.recent': () => {
      const d = new Date();
      d.setDate(d.getDate() - rand(0, 30));
      return d.toISOString().split('T')[0];
    },
    'date.formatted': (p = {}) => {
      const fmt = p.format || 'MM/DD/YYYY';
      const d = new Date();
      d.setFullYear(d.getFullYear() - rand(18, 65));
      d.setMonth(rand(0, 11)); d.setDate(rand(1, 28));
      const MM   = pad(d.getMonth() + 1);
      const DD   = pad(d.getDate());
      const YYYY = String(d.getFullYear());
      const YY   = YYYY.slice(-2);
      return fmt.replace('MM', MM).replace('DD', DD).replace('YYYY', YYYY).replace('YY', YY);
    },

    // Number
    'number.int':     (p = {}) => String(rand(p.min !== undefined ? p.min : 1, p.max !== undefined ? p.max : 1000)),
    'number.float':   (p = {}) => (Math.random() * ((p.max || 1) - (p.min || 0)) + (p.min || 0)).toFixed(p.decimals || 2),
    'number.percent': () => String(rand(0, 100)),

    // Lorem
    'lorem.word':      () => pick(D.loremWords),
    'lorem.words':     (p = {}) => pickN(D.loremWords, p.count || 3).join(' '),
    'lorem.sentence':  () => {
      const words = pickN(D.loremWords, rand(8, 16));
      return words[0].charAt(0).toUpperCase() + words[0].slice(1) + ' ' + words.slice(1).join(' ') + '.';
    },
    'lorem.paragraph': () => {
      return Array.from({ length: rand(3, 6) }, () => generators['lorem.sentence']()).join(' ');
    },

    // Color
    'color.hex':  () => '#' + pad(rand(0, 0xFFFFFF).toString(16), 6),
    'color.rgb':  () => `rgb(${rand(0,255)}, ${rand(0,255)}, ${rand(0,255)})`,
    'color.name': () => pick(D.colorNames),
  };

  // ─── Public API ──────────────────────────────────────────────────────────────

  function generate(name, params = {}) {
    const fn = generators[name];
    if (!fn) { console.warn('[AutoFill] Unknown generator:', name); return ''; }
    return fn(params);
  }

  /**
   * Resolve a value config object:
   *   { mode: 'static',   static: 'John' }
   *   { mode: 'dynamic',  generator: 'person.firstName', params: {} }
   *   { mode: 'template', template: '{{person.firstName}} {{person.lastName}}' }
   *   { mode: 'pick',     options: ['Option A', 'Option B'] }
   */
  function resolveValue(cfg) {
    if (!cfg) return '';
    switch (cfg.mode) {
      case 'static':
        return String(cfg.static !== undefined ? cfg.static : '');

      case 'dynamic':
        return generate(cfg.generator || '', cfg.params || {});

      case 'template':
        return (cfg.template || '').replace(/\{\{([^}]+)\}\}/g, (_, expr) => {
          const parts  = expr.trim().split('|');
          const genName = parts[0].trim();
          const params  = parts[1] ? (() => { try { return JSON.parse(parts[1]); } catch { return {}; } })() : {};
          return generate(genName, params);
        });

      case 'pick':
        return pick(cfg.options || []);

      default:
        return '';
    }
  }

  function listGenerators() {
    return Object.keys(generators).sort();
  }

  return { generate, resolveValue, listGenerators };
})();
