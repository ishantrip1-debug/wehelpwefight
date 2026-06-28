// ---------------------------------------------------------------------------
// Symptom catalog + a transparent, rule-based pattern checker.
//
// IMPORTANT: This is NOT a diagnostic algorithm and makes no claim of
// accuracy. It encodes well-known public "when to see a doctor" guidance
// (the kind published by organizations like the American Cancer Society,
// WHO, NHS, American Heart Association, and American Diabetes Association)
// about which symptom/reading *patterns* warrant a medical visit. It never
// outputs a diagnosis, a probability, or an "accuracy" figure — only a
// plain-language flag plus the reasoning behind it.
// ---------------------------------------------------------------------------

const DURATIONS = [
  { id: 'today', label: 'Just today', weight: 0 },
  { id: 'few_days', label: 'A few days (less than a week)', weight: 1 },
  { id: 'one_two_weeks', label: '1–2 weeks', weight: 2 },
  { id: 'two_plus_weeks', label: '2+ weeks', weight: 3 },
  { id: 'three_plus_weeks', label: '3+ weeks / ongoing', weight: 4 },
];

const DURATION_WEIGHT = Object.fromEntries(DURATIONS.map((d) => [d.id, d.weight]));

// redFlag: true means this symptom alone is worth a prompt medical visit
// (or urgent care), regardless of duration — these mirror standard public
// health guidance, not a personalized risk model.
const SYMPTOMS = [
  // --- Breast cancer ---
  { id: 'breast_lump', label: 'A new lump or thickened area in the breast or underarm', category: 'breast', redFlag: true },
  { id: 'breast_skin_dimpling', label: 'Dimpling, puckering, or pitting of breast skin', category: 'breast', redFlag: true },
  { id: 'nipple_retraction', label: 'Nipple turning inward or changing shape', category: 'breast', redFlag: true },
  { id: 'nipple_discharge_blood', label: 'Bloody or unusual nipple discharge (not breastfeeding)', category: 'breast', redFlag: true },
  { id: 'underarm_swelling', label: 'Swelling or a lump under the arm or near the collarbone', category: 'breast', redFlag: true },
  { id: 'breast_swelling', label: 'Swelling of all or part of a breast', category: 'breast', redFlag: false },
  { id: 'breast_skin_redness', label: 'Redness, warmth, or thickened/scaly skin on the breast or nipple', category: 'breast', redFlag: false },
  { id: 'breast_pain', label: 'Breast or nipple pain not tied to your usual cycle', category: 'breast', redFlag: false },

  // --- Ovarian / gynecologic cancer ---
  { id: 'postmenopausal_bleeding', label: 'Vaginal bleeding after menopause, or between periods', category: 'ovarian', redFlag: true },
  { id: 'severe_sudden_pelvic_pain', label: 'Severe or sudden pelvic/abdominal pain', category: 'ovarian', redFlag: true },
  { id: 'bloating', label: 'Persistent bloating or a swollen abdomen', category: 'ovarian', redFlag: false },
  { id: 'pelvic_pain', label: 'Pelvic or lower abdominal pain', category: 'ovarian', redFlag: false },
  { id: 'feeling_full_quickly', label: 'Feeling full quickly or difficulty eating normal amounts', category: 'ovarian', redFlag: false },
  { id: 'urinary_frequency', label: 'Needing to urinate more urgently or more often than usual', category: 'ovarian', redFlag: false },
  { id: 'bowel_habit_change', label: 'Change in bowel habits (constipation, diarrhea, etc.)', category: 'ovarian', redFlag: false },
  { id: 'indigestion', label: 'Persistent indigestion or nausea', category: 'ovarian', redFlag: false },

  // --- Migraine / headache ---
  { id: 'worst_headache_ever', label: 'Sudden, severe "worst headache of my life"', category: 'migraine', redFlag: true },
  { id: 'headache_with_neuro_symptoms', label: 'Headache with vision loss, weakness, confusion, or slurred speech', category: 'migraine', redFlag: true },
  { id: 'headache_with_fever_stiff_neck', label: 'Headache with fever and a stiff neck', category: 'migraine', redFlag: true },
  { id: 'throbbing_headache', label: 'Throbbing/pulsing headache, often one-sided', category: 'migraine', redFlag: false },
  { id: 'light_sound_sensitivity', label: 'Sensitivity to light or sound during a headache', category: 'migraine', redFlag: false },
  { id: 'visual_aura', label: 'Visual disturbances before/during a headache (flashing lights, blind spots)', category: 'migraine', redFlag: false },
  { id: 'nausea_with_headache', label: 'Nausea or vomiting with a headache', category: 'migraine', redFlag: false },
  { id: 'frequent_headaches', label: 'Headaches on most days, or worsening over time', category: 'migraine', redFlag: false },

  // --- Diabetes ---
  { id: 'dka_warning_signs', label: 'Fruity-smelling breath, confusion, or rapid breathing', category: 'diabetes', redFlag: true },
  { id: 'severe_hypoglycemia_symptoms', label: 'Sudden confusion, fainting, or seizure with low blood sugar', category: 'diabetes', redFlag: true },
  { id: 'excessive_thirst', label: 'Unusual or excessive thirst', category: 'diabetes', redFlag: false },
  { id: 'frequent_urination', label: 'Urinating much more often than usual', category: 'diabetes', redFlag: false },
  { id: 'increased_hunger', label: 'Increased hunger, even after eating', category: 'diabetes', redFlag: false },
  { id: 'unexplained_weight_change_diabetes', label: 'Unexplained weight loss or gain', category: 'diabetes', redFlag: false },
  { id: 'blurred_vision', label: 'Blurred vision', category: 'diabetes', redFlag: false },
  { id: 'slow_healing_sores', label: 'Cuts or sores that heal slowly', category: 'diabetes', redFlag: false },
  { id: 'numbness_tingling', label: 'Numbness or tingling in hands or feet', category: 'diabetes', redFlag: false },

  // --- Blood pressure (high & low) ---
  { id: 'hypertensive_crisis_symptoms', label: 'Severe headache with chest pain, shortness of breath, or vision changes', category: 'bp', redFlag: true },
  { id: 'fainting', label: 'Fainting or near-fainting', category: 'bp', redFlag: true },
  { id: 'dizziness_lightheaded', label: 'Dizziness or lightheadedness, especially standing up', category: 'bp', redFlag: false },
  { id: 'headache_bp', label: 'Headache, often at the back of the head', category: 'bp', redFlag: false },
  { id: 'palpitations', label: 'Heart pounding, racing, or fluttering', category: 'bp', redFlag: false },
  { id: 'nosebleeds', label: 'Unexplained nosebleeds', category: 'bp', redFlag: false },
  { id: 'cold_clammy_skin', label: 'Cold, clammy, or pale skin with fatigue', category: 'bp', redFlag: false },

  // --- General (relevant across conditions) ---
  { id: 'unexplained_weight_loss', label: 'Unexplained, unintentional weight loss', category: 'general', redFlag: true },
  { id: 'persistent_fatigue', label: 'Persistent fatigue not explained by sleep/activity', category: 'general', redFlag: false },
  { id: 'back_pain', label: 'New or worsening lower back pain', category: 'general', redFlag: false },
];

const SYMPTOM_MAP = Object.fromEntries(SYMPTOMS.map((s) => [s.id, s]));

const CATEGORIES = ['breast', 'ovarian', 'migraine', 'diabetes', 'bp', 'general'];
const CATEGORY_LABELS = {
  breast: 'Breast-related',
  ovarian: 'Ovarian / gynecologic',
  migraine: 'Migraine / headache',
  diabetes: 'Diabetes',
  bp: 'Blood pressure',
  general: 'General',
};

// Categories where 2+ symptoms together (each present a week or more) is
// itself a recognized "go see a doctor" pattern, even if no single symptom
// is a hard red flag. This mirrors how these conditions are usually
// described in public health guidance (clusters of vague symptoms matter
// more than any one of them alone).
const COMBO_CATEGORIES = ['ovarian', 'diabetes', 'bp', 'migraine'];

const URGENCY = {
  NONE: 'none',
  MONITOR: 'monitor',
  SOON: 'talk_to_doctor_soon',
  PROMPT: 'see_doctor_promptly',
};

const URGENCY_COPY = {
  [URGENCY.NONE]: {
    title: 'Nothing flagged right now',
    detail: 'Keep logging — patterns over time are more useful than any single day.',
  },
  [URGENCY.MONITOR]: {
    title: 'Worth keeping an eye on',
    detail: 'What you logged is common and often not serious, but if it continues or changes, mention it at your next checkup.',
  },
  [URGENCY.SOON]: {
    title: 'Talk to a doctor soon',
    detail: 'This combination or duration of symptoms is the kind of pattern health guidelines recommend getting checked out — not an emergency, but don’t wait it out on your own.',
  },
  [URGENCY.PROMPT]: {
    title: 'See a doctor promptly',
    detail: 'One or more things you logged are on standard "see a doctor" (or urgent care) warning-sign lists. Please don’t self-medicate or wait this one out.',
  },
};

function urgencyRank(u) {
  return [URGENCY.NONE, URGENCY.MONITOR, URGENCY.SOON, URGENCY.PROMPT].indexOf(u);
}

function maxUrgency(a, b) {
  return urgencyRank(a) >= urgencyRank(b) ? a : b;
}

// Analyze a SINGLE log entry: { symptoms: [{id, durationId}], notes }
function analyzeEntry(entry) {
  const reasons = [];
  let urgency = URGENCY.NONE;

  for (const s of entry.symptoms || []) {
    const def = SYMPTOM_MAP[s.id];
    if (!def) continue;
    const weight = DURATION_WEIGHT[s.durationId] ?? 0;

    if (def.redFlag) {
      urgency = maxUrgency(urgency, URGENCY.PROMPT);
      reasons.push(`${def.label} is on standard medical warning-sign lists regardless of how long it's been going on.`);
    } else if (weight >= 3) {
      urgency = maxUrgency(urgency, URGENCY.SOON);
      reasons.push(`${def.label} has lasted 2+ weeks, which guidelines suggest getting checked.`);
    } else if (weight >= 1) {
      urgency = maxUrgency(urgency, URGENCY.MONITOR);
    }
  }

  // Combination rule, per category: 2+ distinct non-red-flag symptoms in
  // the same entry & category, each lasting 1+ week.
  for (const cat of COMBO_CATEGORIES) {
    const hits = (entry.symptoms || []).filter(
      (s) => SYMPTOM_MAP[s.id]?.category === cat && (DURATION_WEIGHT[s.durationId] ?? 0) >= 2
    );
    if (hits.length >= 2) {
      urgency = maxUrgency(urgency, URGENCY.SOON);
      reasons.push(`Multiple ${CATEGORY_LABELS[cat].toLowerCase()} symptoms together for a week or more is a recognized pattern worth discussing with a doctor, even though each symptom alone can be common and benign.`);
    }
  }

  return { urgency, reasons };
}

// Analyze a TREND across recent entries (last `windowDays`) for one user.
function analyzeTrend(entries, windowDays = 21) {
  const cutoff = Date.now() - windowDays * 24 * 60 * 60 * 1000;
  const recent = entries.filter((e) => new Date(e.date).getTime() >= cutoff);
  if (recent.length === 0) {
    return { urgency: URGENCY.NONE, reasons: [], recurringSymptoms: [] };
  }

  const counts = {};
  for (const e of recent) {
    for (const s of e.symptoms || []) {
      counts[s.id] = (counts[s.id] || 0) + 1;
    }
  }

  const recurringSymptoms = Object.entries(counts)
    .filter(([, count]) => count / recent.length >= 0.5 && count >= 3)
    .map(([id, count]) => ({ ...SYMPTOM_MAP[id], occurrences: count, totalLogs: recent.length }))
    .filter((s) => s.id);

  let urgency = URGENCY.NONE;
  const reasons = [];
  if (recurringSymptoms.length > 0) {
    urgency = URGENCY.SOON;
    for (const s of recurringSymptoms) {
      reasons.push(`"${s.label}" showed up in ${s.occurrences} of your last ${s.totalLogs} logs — recurring patterns like this are worth raising with a doctor even if each day felt mild.`);
    }
  }
  const recurringByCat = {};
  for (const s of recurringSymptoms) {
    recurringByCat[s.category] = (recurringByCat[s.category] || 0) + 1;
  }
  for (const cat of COMBO_CATEGORIES) {
    if ((recurringByCat[cat] || 0) >= 2) {
      urgency = URGENCY.PROMPT;
      reasons.push(`Several ${CATEGORY_LABELS[cat].toLowerCase()} symptoms have been recurring together over multiple weeks — this kind of combination is specifically called out in awareness guidance as worth a prompt doctor visit.`);
    }
  }

  return { urgency, reasons, recurringSymptoms };
}

module.exports = {
  SYMPTOMS,
  SYMPTOM_MAP,
  DURATIONS,
  CATEGORIES,
  CATEGORY_LABELS,
  URGENCY,
  URGENCY_COPY,
  analyzeEntry,
  analyzeTrend,
  maxUrgency,
};
