export const OFFICIAL_SERVICE_CODES = [
  { code: 'LAB', label: 'Lab & Sample Collection', keywords: ['lab_technician', 'lab', 'blood', 'sample', 'phleb', 'diagnostic'] },
  { code: 'NUR', label: 'Nursing', keywords: ['nursing', 'nurse'] },
  { code: 'CGR', label: 'Caretaker', keywords: ['caretaker', 'caregiver', 'elder', 'bedridden', 'post-surgery', 'post surgery', 'post-hospital', 'post hospital', 'mother', 'pregnancy', 'maternity'] },
  { code: 'PHY', label: 'Physiotherapy', keywords: ['physiotherapy', 'physio', 'occupational', 'rehab'] },
  { code: 'ECG', label: 'ECG at Home', keywords: ['ecg'] },
  { code: 'AMB', label: 'Ambulance', keywords: ['ambulance'] },
  { code: 'HOS', label: 'Hospital Connect', keywords: ['hospital'] },
  { code: 'WHS', label: 'Workplace Health Screening', keywords: ['workplace', 'health camp', 'health_camps'] },
  { code: 'EHC', label: 'Employee Health Check-up', keywords: ['employee', 'checkup', 'preventive'] },
  { code: 'DRC', label: 'Allopathic Doctor e-Consultation', keywords: ['doctor', 'consult', 'speech', 'audiology'] },
  { code: 'AYR', label: 'Ayurveda Consultation', keywords: ['ayurveda', 'ayush'] },
  { code: 'THE', label: 'Homeopathy Consultation', keywords: ['homeopathy'] },
  { code: 'UNN', label: 'Unani Consultation', keywords: ['unani'] },
  { code: 'DTC', label: 'Dietician / Nutrition Consultation', keywords: ['dietician', 'nutrition', 'lifestyle'] },
  { code: 'YOG', label: 'Yoga & Naturopathy', keywords: ['yoga', 'naturopathy'] },
];

/**
 * Resolves the official 3-letter Service Code (or 'X' for multiple services)
 * from a service title, form_type, or multi-service string.
 */
export const getOfficialServiceCode = (input) => {
  const text = String(input || '').trim().toLowerCase();
  if (!text) return 'X';

  // Multiple comma-separated services -> 'X' (Multiple service after main service)
  if (text.includes(',')) {
    const parts = text.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) return 'X';
  }

  for (const entry of OFFICIAL_SERVICE_CODES) {
    if (entry.keywords.some(k => text.includes(k))) {
      return entry.code;
    }
  }
  return 'AMP';
};

