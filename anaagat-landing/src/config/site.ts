// Single source of truth for business data. Nothing here is invented:
// a stat with value null stays hidden until a real number is filled in.
export interface Stat {
  id: string;
  value: number | null;
  suffix: string;
  label: { en: string; hi: string };
}

export const site = {
  name: 'Anaagat Humanpower',
  nameHi: 'अनागत ह्यूमनपावर',
  url: 'https://anaagathr.com',
  tagline: {
    en: 'Hire, deploy, pay, comply. One partner.',
    hi: 'भर्ती, तैनाती, वेतन, अनुपालन। एक साथी।',
  },
  phoneDisplay: '+91 90019 65072',
  phoneE164: '+919001965072',
  whatsapp: 'https://wa.me/919001965072',
  hours: {
    tz: 'Asia/Kolkata',
    days: [1, 2, 3, 4, 5, 6],
    open: '09:30',
    close: '18:30',
  }, // Mon–Sat
  address: {
    en: '7/357, Sector 7, Malviya Nagar, Jaipur, Rajasthan 302017',
    hi: '7/357, सेक्टर 7, मालवीय नगर, जयपुर, राजस्थान 302017',
    // The same address split up, for the JSON-LD PostalAddress.
    street: '7/357, Sector 7, Malviya Nagar',
    locality: 'Jaipur',
    region: 'Rajasthan',
    postalCode: '302017',
    country: 'IN',
    mapsUrl:
      'https://www.google.com/maps/search/?api=1&query=7%2F357+Sector+7+Malviya+Nagar+Jaipur+302017',
  },
  recruitkrUrl: 'https://recruitkr.com', // confirm
  form: { endpoint: '/api/quote' }, // POST JSON endpoint (functions/api/quote.js); empty = show configured-error state
  showLabourCodesNote: false, // set true after confirming copy
  stats: [
    {
      id: 'clients',
      value: null,
      suffix: '+',
      label: { en: 'Client companies', hi: 'क्लाइंट कंपनियाँ' },
    },
    {
      id: 'workforce',
      value: null,
      suffix: '+',
      label: { en: 'Workers on payroll', hi: 'पेरोल पर कर्मचारी' },
    },
    {
      id: 'years',
      value: null,
      suffix: '',
      label: { en: 'Years in operation', hi: 'वर्षों का अनुभव' },
    },
    {
      id: 'cities',
      value: null,
      suffix: '',
      label: { en: 'Cities served', hi: 'शहरों में सेवा' },
    },
  ] as Stat[],
};
