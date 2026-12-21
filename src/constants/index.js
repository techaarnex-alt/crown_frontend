export const STORAGE_KEY = 'crown-pathology-workflow-v1';
export const CATALOGUE_VERSION = 2;

const CROWN_ADDRESS = 'Sector 16, Vridavan Road, Ishwar Kheda, Opp. Durga Mandir, Near Kalendi Park, S.G.P.G.I., Lucknow, Uttar Pradesh - 226929';

export const SAMPLE_TYPES = [
  'Blood',
  'Body Fluid',
  'Bone Marrow',
  'Cytology',
  'Other Specimens',
  'Pus / Discharge',
  'Semen',
  'Skin / Hair / Nail',
  'Sputum',
  'Stool',
  'Swab',
  'Tissue / Biopsy',
  'Urine',
];

export const DEFAULT_USER = {
  id: '6afea8aca66c8e089c37e22f',
  name: 'Super Administrator',
  username: 'admin',
  email: 'admin@crownpathology.in',
  role: 'administrator',
  laboratory: {
    _id: '6afea89e3c0b9ae4477e9de8',
    name: 'Crown Pathology Center (CPC)',
    code: 'CPC',
    address: CROWN_ADDRESS,
    phones: ['8881403017'],
    email: 'palm84869@gmail.com',
    medicalCertificate: '',
    authorisedSignatory: 'Dr. Parul Hans, MD (Pathology), Consultant Pathologist (Reg No. 00233)',
    registrationDetails: '',
    letterheadAssetUrl: '/crown-report-letterhead.jpg',
    watermarkAssetUrl: '/crown-report-watermark.png',
    timezone: 'Asia/Kolkata',
    isActive: true,
    createdAt: '2026-11-19T07:43:26.411Z',
    updatedAt: '2026-11-19T07:43:26.411Z',
    __v: 0,
  },
};

export const DEFAULT_DOCTORS = [];
export const TESTS = [];
export const TEST_GROUPS = [];

export const GROUP_CATEGORIES = {
  cbc: 'Haematology',
  diabetes: 'Biochemistry',
  lft: 'Biochemistry',
  rft: 'Biochemistry',
  lipid: 'Biochemistry',
  thyroid: 'Hormones',
  coagulation: 'Haematology',
  urine: 'Clinical Pathology',
  stool: 'Clinical Pathology',
  iron: 'Biochemistry',
  dengue: 'Serology',
  widal: 'Serology',
};

export const DEFAULT_LAB_PROFILE = {
  name: 'Crown Pathology Center (CPC)',
  tagline: 'Pathology & Diagnostic Centre',
  address: CROWN_ADDRESS,
  phones: ['8881403017'],
  email: 'palm84869@gmail.com',
  certificateNumber: '',
  registrationAuthority: '',
  signatory: {
    name: 'Dr. Parul Hans',
    degrees: 'MD (Pathology)',
    designation: 'Consultant Pathologist',
  },
  authorisedSignatory: 'Dr. Parul Hans, MD (Pathology), Consultant Pathologist (Reg No. 00233)',
};
