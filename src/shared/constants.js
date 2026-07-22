// Shared between the Express server and the React frontend — single source of truth.

// Locked 10-stage pipeline, in this exact order.
export const PIPELINE_STAGES = [
  'Outreach in progress',
  'Meeting scheduled',
  'Awaiting contract',
  'Building site',
  'Review 1',
  'Fine tuning',
  'Review 2',
  'Final build',
  'Final review',
  'Contract paid / site live',
];

export const ACTIVITY_METHODS = ['call', 'text', 'dm', 'email'];

// Result options only apply when method === 'call'.
export const CALL_RESULTS = [
  { value: 'left_voicemail', label: 'Left voicemail' },
  { value: 'spoke_front_desk', label: 'Spoke to front desk' },
  { value: 'spoke_dm', label: 'Spoke to DM' },
  { value: 'no_answer', label: 'No answer' },
];

export const CONTACT_TYPES = ['name', 'phone', 'email'];
