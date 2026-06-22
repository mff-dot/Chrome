/**
 * background.js — Service Worker for AutoFill Pro
 * Seeds default profiles on first install.
 */

const DEFAULT_PROFILES = [
  {
    id: 'personal',
    name: 'Personal',
    description: 'General personal information',
    fields: [
      {
        label: 'First Name',
        selectors: [
          { type: 'id',           value: 'firstName'   },
          { type: 'id',           value: 'first_name'  },
          { type: 'id',           value: 'fname'       },
          { type: 'name',         value: 'firstName'   },
          { type: 'name',         value: 'first_name'  },
          { type: 'name',         value: 'fname'       },
          { type: 'autocomplete', value: 'given-name'  },
          { type: 'placeholder',  value: 'First Name'  },
          { type: 'label-text',   value: 'First Name'  }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'person.firstName' }
      },
      {
        label: 'Last Name',
        selectors: [
          { type: 'id',           value: 'lastName'    },
          { type: 'id',           value: 'last_name'   },
          { type: 'id',           value: 'lname'       },
          { type: 'name',         value: 'lastName'    },
          { type: 'name',         value: 'last_name'   },
          { type: 'name',         value: 'lname'       },
          { type: 'autocomplete', value: 'family-name' },
          { type: 'placeholder',  value: 'Last Name'   },
          { type: 'label-text',   value: 'Last Name'   }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'person.lastName' }
      },
      {
        label: 'Full Name',
        selectors: [
          { type: 'id',           value: 'fullName'    },
          { type: 'id',           value: 'full_name'   },
          { type: 'name',         value: 'fullName'    },
          { type: 'name',         value: 'full_name'   },
          { type: 'name',         value: 'name'        },
          { type: 'autocomplete', value: 'name'        },
          { type: 'placeholder',  value: 'Full Name'   },
          { type: 'label-text',   value: 'Full Name'   }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'person.fullName' }
      },
      {
        label: 'Email',
        selectors: [
          { type: 'id',           value: 'email'       },
          { type: 'name',         value: 'email'       },
          { type: 'css',          value: "input[type='email']" },
          { type: 'autocomplete', value: 'email'       },
          { type: 'placeholder',  value: 'Email'       },
          { type: 'label-text',   value: 'Email'       }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'internet.email' }
      },
      {
        label: 'Phone',
        selectors: [
          { type: 'id',           value: 'phone'       },
          { type: 'id',           value: 'phoneNumber' },
          { type: 'name',         value: 'phone'       },
          { type: 'name',         value: 'phoneNumber' },
          { type: 'name',         value: 'phone_number'},
          { type: 'css',          value: "input[type='tel']" },
          { type: 'autocomplete', value: 'tel'         },
          { type: 'placeholder',  value: 'Phone'       },
          { type: 'label-text',   value: 'Phone'       }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'phone.number' }
      },
      {
        label: 'Date of Birth',
        selectors: [
          { type: 'id',           value: 'dob'          },
          { type: 'id',           value: 'dateOfBirth'  },
          { type: 'id',           value: 'birthdate'    },
          { type: 'name',         value: 'dob'          },
          { type: 'name',         value: 'dateOfBirth'  },
          { type: 'name',         value: 'date_of_birth'},
          { type: 'name',         value: 'birthdate'    },
          { type: 'autocomplete', value: 'bday'         },
          { type: 'label-text',   value: 'Date of Birth'},
          { type: 'label-text',   value: 'Birth Date'   }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'date.birthday' }
      },
      {
        label: 'Street Address',
        selectors: [
          { type: 'id',           value: 'address'       },
          { type: 'id',           value: 'streetAddress' },
          { type: 'name',         value: 'address'       },
          { type: 'name',         value: 'address1'      },
          { type: 'name',         value: 'street_address'},
          { type: 'autocomplete', value: 'street-address'},
          { type: 'placeholder',  value: 'Street Address'},
          { type: 'label-text',   value: 'Address'       }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'address.street' }
      },
      {
        label: 'City',
        selectors: [
          { type: 'id',           value: 'city'          },
          { type: 'name',         value: 'city'          },
          { type: 'autocomplete', value: 'address-level2'},
          { type: 'placeholder',  value: 'City'          },
          { type: 'label-text',   value: 'City'          }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'address.city' }
      },
      {
        label: 'State',
        selectors: [
          { type: 'id',           value: 'state'         },
          { type: 'name',         value: 'state'         },
          { type: 'autocomplete', value: 'address-level1'},
          { type: 'label-text',   value: 'State'         }
        ],
        fieldType: 'auto',
        value: { mode: 'dynamic', generator: 'address.stateCode' }
      },
      {
        label: 'ZIP Code',
        selectors: [
          { type: 'id',           value: 'zip'           },
          { type: 'id',           value: 'zipCode'       },
          { type: 'id',           value: 'postalCode'    },
          { type: 'name',         value: 'zip'           },
          { type: 'name',         value: 'zip_code'      },
          { type: 'name',         value: 'postal_code'   },
          { type: 'autocomplete', value: 'postal-code'   },
          { type: 'placeholder',  value: 'ZIP'           },
          { type: 'placeholder',  value: 'Postal Code'   },
          { type: 'label-text',   value: 'ZIP'           }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'address.zip' }
      },
      {
        label: 'Country',
        selectors: [
          { type: 'id',           value: 'country'       },
          { type: 'name',         value: 'country'       },
          { type: 'autocomplete', value: 'country'       },
          { type: 'label-text',   value: 'Country'       }
        ],
        fieldType: 'auto',
        value: { mode: 'dynamic', generator: 'address.countryCode' }
      },
      {
        label: 'Username',
        selectors: [
          { type: 'id',          value: 'username'  },
          { type: 'name',        value: 'username'  },
          { type: 'placeholder', value: 'Username'  },
          { type: 'label-text',  value: 'Username'  }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'internet.username' }
      },
      {
        label: 'Password',
        selectors: [
          { type: 'id',  value: 'password'   },
          { type: 'name', value: 'password'  },
          { type: 'css',  value: "input[type='password']" }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'internet.password' }
      }
    ]
  },
  {
    id: 'business',
    name: 'Business',
    description: 'Business / professional contact information',
    fields: [
      {
        label: 'First Name',
        selectors: [
          { type: 'id',   value: 'firstName'  },
          { type: 'name', value: 'firstName'  },
          { type: 'name', value: 'first_name' },
          { type: 'autocomplete', value: 'given-name' }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'person.firstName' }
      },
      {
        label: 'Last Name',
        selectors: [
          { type: 'id',   value: 'lastName'   },
          { type: 'name', value: 'lastName'   },
          { type: 'name', value: 'last_name'  },
          { type: 'autocomplete', value: 'family-name' }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'person.lastName' }
      },
      {
        label: 'Business Email',
        selectors: [
          { type: 'id',   value: 'email'       },
          { type: 'name', value: 'email'       },
          { type: 'css',  value: "input[type='email']" },
          { type: 'label-text', value: 'Email' }
        ],
        fieldType: 'text',
        value: {
          mode: 'template',
          template: '{{person.firstName|"".toLowerCase()}}.{{person.lastName}}@{{internet.domain}}'
        }
      },
      {
        label: 'Company',
        selectors: [
          { type: 'id',           value: 'company'       },
          { type: 'id',           value: 'companyName'   },
          { type: 'name',         value: 'company'       },
          { type: 'name',         value: 'company_name'  },
          { type: 'autocomplete', value: 'organization'  },
          { type: 'placeholder',  value: 'Company'       },
          { type: 'label-text',   value: 'Company'       }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'company.name' }
      },
      {
        label: 'Job Title',
        selectors: [
          { type: 'id',          value: 'jobTitle'        },
          { type: 'id',          value: 'title'           },
          { type: 'name',        value: 'jobTitle'        },
          { type: 'name',        value: 'job_title'       },
          { type: 'placeholder', value: 'Job Title'       },
          { type: 'label-text',  value: 'Job Title'       },
          { type: 'label-text',  value: 'Title'           }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'company.jobTitle' }
      },
      {
        label: 'Department',
        selectors: [
          { type: 'id',         value: 'department'      },
          { type: 'name',       value: 'department'      },
          { type: 'label-text', value: 'Department'      }
        ],
        fieldType: 'auto',
        value: { mode: 'dynamic', generator: 'company.department' }
      },
      {
        label: 'Work Phone',
        selectors: [
          { type: 'id',   value: 'phone'       },
          { type: 'name', value: 'phone'       },
          { type: 'css',  value: "input[type='tel']" },
          { type: 'autocomplete', value: 'tel' }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'phone.number' }
      },
      {
        label: 'Website',
        selectors: [
          { type: 'id',   value: 'website'     },
          { type: 'name', value: 'website'     },
          { type: 'name', value: 'url'         },
          { type: 'css',  value: "input[type='url']" },
          { type: 'label-text', value: 'Website' }
        ],
        fieldType: 'text',
        value: { mode: 'dynamic', generator: 'internet.url' }
      },
      {
        label: 'Industry',
        selectors: [
          { type: 'id',         value: 'industry'  },
          { type: 'name',       value: 'industry'  },
          { type: 'label-text', value: 'Industry'  }
        ],
        fieldType: 'auto',
        value: { mode: 'dynamic', generator: 'company.industry' }
      },
      {
        label: 'Message / Notes',
        selectors: [
          { type: 'id',          value: 'message'  },
          { type: 'id',          value: 'notes'    },
          { type: 'name',        value: 'message'  },
          { type: 'name',        value: 'notes'    },
          { type: 'css',         value: 'textarea' },
          { type: 'label-text',  value: 'Message'  },
          { type: 'label-text',  value: 'Notes'    }
        ],
        fieldType: 'textarea',
        value: { mode: 'dynamic', generator: 'lorem.paragraph' }
      }
    ]
  }
];

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await chrome.storage.local.set({
      profiles: DEFAULT_PROFILES,
      activeProfileId: 'personal'
    });
    console.log('[AutoFill Pro] Installed — default profiles loaded.');
  }
});
