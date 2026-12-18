/**
 * Five ready-to-print US trade contractor invoice & estimate presets.
 *
 * Each preset uses a distinct, print-safe color palette (legible in both
 * color and B&W grayscale printing), realistic trade line items, units,
 * license/insurance details, Venmo/Zelle payment instructions, and trade terms.
 */

export const PRESET_THEMES = Object.freeze({
  plumbing: Object.freeze({
    primary: '#1B365D',
    accent: '#B45309',
    tint: '#F5F8FC',
    border: '#CBD5E1',
    muted: '#475569',
  }),
  handyman: Object.freeze({
    primary: '#292524',
    accent: '#9A3412',
    tint: '#FAF7F4',
    border: '#D6D3D1',
    muted: '#57534E',
  }),
  electrical: Object.freeze({
    primary: '#14532D',
    accent: '#B45309',
    tint: '#F4F9F5',
    border: '#C6D8CC',
    muted: '#3F5A48',
  }),
  cleaning: Object.freeze({
    primary: '#0F4C5C',
    accent: '#0F766E',
    tint: '#F3FAFA',
    border: '#C5DCDC',
    muted: '#47656C',
  }),
  freelance: Object.freeze({
    primary: '#1E293B',
    accent: '#4338CA',
    tint: '#F7F8FD',
    border: '#CBD5E1',
    muted: '#475569',
  }),
});

const RAW_PRESETS = {
  plumbing: {
    preset: 'plumbing',
    presetLabel: 'Plumbing Contractor Invoice',
    type: 'invoice',
    pageSize: 'letter',
    stamp: 'paid',
    currencySymbol: '$',
    invoiceNumber: 'INV-PLB-2026-1042',
    issueDate: '2026-04-12',
    dueDate: '2026-04-26',
    jobNumber: 'WO-8841',
    projectTitle: 'Emergency 50-Gallon Water Heater Replacement & Copper Supply Repair',
    business: {
      name: 'Copperline Plumbing & Mechanical LLC',
      trade: 'Licensed Residential & Commercial Plumbing',
      license: 'CA-C36 License #948210 · Bonded & Insured ($2M GL)',
      address: '1420 Harbor Industrial Way, Suite B\nSacramento, CA 95814',
      phone: '(916) 555-0182',
      email: 'billing@copperlineplumbing.example',
    },
    client: {
      name: 'Elena Martinez',
      company: 'Martinez Residence',
      address: '742 Cedar Glen Court\nSacramento, CA 95819',
      phone: '(916) 555-0144',
      email: 'elena.martinez@homeowner.example',
    },
    items: [
      {
        description: '50-Gallon Atmospheric Gas Water Heater (6-Yr Tank Warranty, 40k BTU)',
        quantity: 1,
        unit: 'ea',
        unitPrice: '945.00',
        taxable: true,
      },
      {
        description: '3/4" Type-L Copper Supply Line Re-Pipe, Ball Shutoff Valve & Dielectric Unions',
        quantity: 14,
        unit: 'ft',
        unitPrice: '18.50',
        taxable: true,
      },
      {
        description: 'Thermal Expansion Tank (2-Gal), T&P Discharge Line & Seismic Strapping Kit',
        quantity: 1,
        unit: 'lot',
        unitPrice: '165.00',
        taxable: true,
      },
      {
        description: 'Master Plumber Installation, Drain-Down, Pressure Test & Haul-Away of Old Unit',
        quantity: 3.5,
        unit: 'hr',
        unitPrice: '135.00',
        taxable: false,
      },
    ],
    taxRate: 8.25,
    depositPercent: 50,
    payment: {
      venmo: '@CopperlinePlumbing',
      zelle: 'billing@copperlineplumbing.example',
      checkPayableTo: 'Copperline Plumbing & Mechanical LLC',
      instructions: 'Reference Invoice #INV-PLB-2026-1042 in Venmo or Zelle memo.',
    },
    notes:
      'All joints pressure-tested at 65 PSI with zero leaks. Manufacturer tank warranty registered under homeowner name.',
    terms:
      '1-Year Workmanship Warranty on labor and soldered copper fittings. Materials covered by manufacturer warranty. Balance due upon completion unless Net 14 approved in writing.',
  },

  handyman: {
    preset: 'handyman',
    presetLabel: 'Handyman Services Estimate',
    type: 'estimate',
    pageSize: 'letter',
    stamp: 'estimate',
    currencySymbol: '$',
    invoiceNumber: 'EST-HND-2026-0318',
    issueDate: '2026-04-14',
    dueDate: '2026-05-14',
    jobNumber: 'EST-318-OAK',
    projectTitle: 'Cedar Deck Railing Reinforcement, Drywall Patching & Door Alignment',
    business: {
      name: 'Oak & Wrench Home Repair',
      trade: 'Carpentry, Drywall & General Home Maintenance',
      license: 'WA Reg #OAKWRHR842KL · Insured ($1M Liability)',
      address: '890 Pinehurst Ave NE\nTacoma, WA 98406',
      phone: '(253) 555-0194',
      email: 'quotes@oakandwrench.example',
    },
    client: {
      name: 'David & Sarah Brooks',
      company: 'Brooks Family Home',
      address: '3112 Maple Ridge Drive\nTacoma, WA 98407',
      phone: '(253) 555-0163',
      email: 'dbrooks@residence.example',
    },
    items: [
      {
        description: 'Cedar Deck Top Rail & Baluster Replacement (Exterior Structural Screws & Brackets)',
        quantity: 4.5,
        unit: 'hr',
        unitPrice: '92.00',
        taxable: true,
      },
      {
        description: 'Western Red Cedar 2x4 Rail Stock, Galvanized Ledger Bolts & Exterior Wood Sealant',
        quantity: 1,
        unit: 'lot',
        unitPrice: '184.50',
        taxable: true,
      },
      {
        description: 'Hallway Drywall Patching (3 Openings), Tape, Feather-Sand & Stain-Block Primer',
        quantity: 2.25,
        unit: 'hr',
        unitPrice: '92.00',
        taxable: true,
      },
      {
        description: 'Interior Hollow-Core Door Hinge Re-Shimming & Strike Plate Alignment (3 Doors)',
        quantity: 3,
        unit: 'ea',
        unitPrice: '55.00',
        taxable: true,
      },
    ],
    taxRate: 8.5,
    depositPercent: 50,
    payment: {
      venmo: '@OakAndWrench',
      zelle: '(253) 555-0194',
      checkPayableTo: 'Oak & Wrench Home Repair',
      instructions: '50% deposit locks scheduled work date; remaining balance due upon walkthrough sign-off.',
    },
    notes:
      'Estimate valid for 30 days. Finish paint color matching uses client-supplied wall paint. Job site swept and debris hauled daily.',
    terms:
      'Hidden structural rot or electrical/plumbing hazards discovered after opening drywall require written change-order approval before proceeding. 90-day workmanship guarantee.',
  },

  electrical: {
    preset: 'electrical',
    presetLabel: 'Electrical Contractor Invoice',
    type: 'invoice',
    pageSize: 'letter',
    stamp: 'none',
    currencySymbol: '$',
    invoiceNumber: 'INV-ELC-2026-0791',
    issueDate: '2026-04-15',
    dueDate: '2026-04-30',
    jobNumber: 'PERMIT-26-4419',
    projectTitle: '200A Main Service Panel Upgrade & Dedicated 50A Level 2 EV Charger Circuit',
    business: {
      name: 'Gridworks Electrical Contracting Inc.',
      trade: 'Master Electricians · Panel Upgrades & EV Charging',
      license: 'TX-TECL #31804 · Master Lic #ME-194022 · Insured',
      address: '4150 Burnet Commerce Pkwy, Unit 104\nAustin, TX 78756',
      phone: '(512) 555-0127',
      email: 'ar@gridworkselectric.example',
    },
    client: {
      name: 'Marcus Chen',
      company: 'Chen Residence — Garage & Main Service',
      address: '209 Barton Creek Terrace\nAustin, TX 78704',
      phone: '(512) 555-0175',
      email: 'mchen@austinhome.example',
    },
    items: [
      {
        description: '200A 40-Space Copper-Bus Main Breaker Load Center, AFCI/GFCI Breakers & Whole-Home SPD',
        quantity: 1,
        unit: 'ea',
        unitPrice: '1180.00',
        taxable: true,
      },
      {
        description: '6/3 NM-B Copper Feeder Cable, 50A 2-Pole Breaker & Industrial NEMA 14-50 EV Receptacle',
        quantity: 45,
        unit: 'ft',
        unitPrice: '9.25',
        taxable: true,
      },
      {
        description: 'Licensed Electrician & Apprentice Labor — Cutover, Grounding Rods & Circuit Directory',
        quantity: 6.5,
        unit: 'hr',
        unitPrice: '165.00',
        taxable: false,
      },
      {
        description: 'Municipal Electrical Permit & City Inspection Coordination (Pass-Through Fee)',
        quantity: 1,
        unit: 'permit',
        unitPrice: '185.00',
        taxable: false,
      },
    ],
    taxRate: 8.25,
    depositPercent: 50,
    payment: {
      venmo: '@GridworksElectric',
      zelle: 'ar@gridworkselectric.example',
      checkPayableTo: 'Gridworks Electrical Contracting Inc.',
      instructions: 'Include Invoice #INV-ELC-2026-0791 on electronic transfers. ACH available on request.',
    },
    notes:
      'All work performed to NEC 2023 code. Panel schedule typed and affixed inside enclosure door. Passed city rough and final inspection.',
    terms:
      '2-Year Craftsmanship Warranty on panel terminations and branch circuit wiring. Payment due Net 15; late balances after 30 days accrue 1.5% monthly service charge.',
  },

  cleaning: {
    preset: 'cleaning',
    presetLabel: 'Property Cleaning Invoice',
    type: 'invoice',
    pageSize: 'letter',
    stamp: 'paid',
    currencySymbol: '$',
    invoiceNumber: 'INV-CLN-2026-0519',
    issueDate: '2026-04-16',
    dueDate: '2026-04-16',
    jobNumber: 'TURN-22B',
    projectTitle: 'Full Move-Out Deep Clean, Kitchen Appliance Detailing & Interior Glass',
    business: {
      name: 'Brightstone Property Cleaning Co.',
      trade: 'Move-Out, Turnover & Eco-Safe Residential Cleaning',
      license: 'Insured & Bonded #CLN-88241 · EPA Safer Choice Supplies',
      address: '612 East Colfax Ave, Suite 210\nDenver, CO 80203',
      phone: '(303) 555-0158',
      email: 'pay@brightstoneclean.example',
    },
    client: {
      name: 'Hannah Lindqvist',
      company: 'Parkview Leasing — Unit 4B Turnover',
      address: '1845 Downing Street, Apt 4B\nDenver, CO 80218',
      phone: '(303) 555-0132',
      email: 'hannah@parkviewleasing.example',
    },
    items: [
      {
        description: 'Move-Out Deep Clean Package (3 Bed / 2 Bath, Baseboards, Cabinets Inside & Out)',
        quantity: 1,
        unit: 'flat',
        unitPrice: '340.00',
        taxable: true,
      },
      {
        description: 'Interior Oven Degrease & Refrigerator/Freezer Shelf Sanitizing Detail',
        quantity: 2,
        unit: 'ea',
        unitPrice: '45.00',
        taxable: true,
      },
      {
        description: 'Interior Window Panes, Tracks & Sliding Patio Door Glass Polishing',
        quantity: 12,
        unit: 'pane',
        unitPrice: '8.50',
        taxable: true,
      },
      {
        description: 'HEPA Carpet Extraction — Primary Bedroom & Living Room Area',
        quantity: 1.5,
        unit: 'hr',
        unitPrice: '68.00',
        taxable: true,
      },
    ],
    discountAmount: '25.00',
    taxRate: 6.5,
    depositPercent: 50,
    payment: {
      venmo: '@BrightstoneClean',
      zelle: 'pay@brightstoneclean.example',
      checkPayableTo: 'Brightstone Property Cleaning Co.',
      instructions: 'Returning property-manager bundle discount ($25.00) applied above.',
    },
    notes:
      'Checklist signed off with walkthrough photos delivered to property manager. Keys returned to lockbox at 3:45 PM.',
    terms:
      '24-Hour Satisfaction Guarantee: report any missed inspection checklist item within 24 hours for a complimentary touch-up visit.',
  },

  freelance: {
    preset: 'freelance',
    presetLabel: 'Freelance Studio Invoice',
    type: 'invoice',
    pageSize: 'letter',
    stamp: 'none',
    currencySymbol: '$',
    invoiceNumber: 'INV-DEV-2026-0084',
    issueDate: '2026-04-17',
    dueDate: '2026-05-02',
    jobNumber: 'SOW-Q2-PERF',
    projectTitle: 'Web Performance Audit, Design System Sprint & Accessibility Remediation',
    business: {
      name: 'Northstar Frontend Studio LLC',
      trade: 'Independent Web Engineering & UI Architecture',
      license: 'OR Business Reg #2026-7714 · W-9 On File',
      address: '214 NW Flanders Street, #308\nPortland, OR 97209',
      phone: '(503) 555-0119',
      email: 'invoices@northstarstudio.example',
    },
    client: {
      name: 'Jordan Patel',
      company: 'Harborleaf Commerce Inc.',
      address: '500 Terry Ave N, Suite 400\nSeattle, WA 98109',
      phone: '(206) 555-0188',
      email: 'ap@harborleaf.example',
    },
    items: [
      {
        description: 'Core Web Vitals Audit (LCP, CLS, INP Profiling & Prioritized Remediation Plan)',
        quantity: 1,
        unit: 'flat',
        unitPrice: '1250.00',
        taxable: false,
      },
      {
        description: 'Checkout Component Refactor & Responsive Print Stylesheet Implementation',
        quantity: 12.5,
        unit: 'hr',
        unitPrice: '145.00',
        taxable: false,
      },
      {
        description: 'WCAG 2.2 AA Keyboard Navigation, Focus Trap & Screen-Reader Remediation',
        quantity: 6.75,
        unit: 'hr',
        unitPrice: '145.00',
        taxable: false,
      },
    ],
    taxRate: 0,
    depositPercent: 50,
    payment: {
      venmo: '@NorthstarStudio',
      zelle: 'invoices@northstarstudio.example',
      checkPayableTo: 'Northstar Frontend Studio LLC',
      instructions: 'Reference INV-DEV-2026-0084. Wire / ACH routing details available via email.',
    },
    notes:
      'Deliverables merged to release branch with Lighthouse Performance 98/100 and zero critical axe-core accessibility issues.',
    terms:
      'Net 15 payment terms. Full intellectual property rights to custom deliverables transfer to client upon receipt of final balance payment.',
  },
};

export const PRESET_NAMES = Object.freeze(Object.keys(RAW_PRESETS));

/**
 * List metadata summaries for all 5 built-in presets.
 * @returns {Array<{ name: string, label: string, type: string, defaultStamp: string, businessName: string, projectTitle: string }>}
 */
export function listPresets() {
  return PRESET_NAMES.map((name) => {
    const p = RAW_PRESETS[name];
    return {
      name,
      label: p.presetLabel,
      type: p.type,
      defaultStamp: p.stamp,
      businessName: p.business.name,
      projectTitle: p.projectTitle,
    };
  });
}

/**
 * Get a deep-cloned copy of a built-in trade preset by name.
 * @param {string} name
 * @returns {object}
 */
export function getPreset(name) {
  const key = String(name ?? '').trim().toLowerCase();
  const preset = RAW_PRESETS[key];
  if (!preset) {
    throw new Error(
      `Unknown preset "${name}". Available presets: ${PRESET_NAMES.join(', ')}.`
    );
  }
  return structuredClone(preset);
}
