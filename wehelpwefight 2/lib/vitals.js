// ---------------------------------------------------------------------------
// Numeric vitals classification (blood pressure, blood glucose).
//
// Thresholds below are the standard public reference ranges published by
// major health bodies (American Heart Association for blood pressure;
// American Diabetes Association / WHO for glucose). They are general
// population reference ranges, NOT a personalized diagnosis — people on
// medication, who are pregnant, athletes, etc. should go by the targets
// their own doctor gives them, which can differ from these defaults. We
// say this explicitly in the UI everywhere a reading is classified.
// ---------------------------------------------------------------------------

const { URGENCY } = require('./rules');

function classifyBP(systolic, diastolic) {
  const s = Number(systolic);
  const d = Number(diastolic);
  if (!Number.isFinite(s) || !Number.isFinite(d) || s <= 0 || d <= 0) {
    return { urgency: URGENCY.NONE, label: 'Invalid reading', reasons: [] };
  }

  // Hypertensive crisis
  if (s >= 180 || d >= 120) {
    return {
      urgency: URGENCY.PROMPT,
      label: 'Hypertensive crisis range',
      reasons: ['A reading this high (≥180/120) is considered a hypertensive crisis by AHA guidance — seek medical care promptly, and urgently if you also have chest pain, shortness of breath, vision changes, or severe headache.'],
    };
  }
  // Low BP with risk of symptoms
  if (s < 90 || d < 60) {
    return {
      urgency: URGENCY.SOON,
      label: 'Low blood pressure range',
      reasons: ['Readings below 90/60 are commonly considered low blood pressure (hypotension). If you feel dizzy, faint, or unwell with this, it’s worth a doctor’s visit — sooner if symptoms are severe.'],
    };
  }
  // High stage 2
  if (s >= 140 || d >= 90) {
    return {
      urgency: URGENCY.SOON,
      label: 'High blood pressure (Stage 2 range)',
      reasons: ['140/90 or higher is Stage 2 high blood pressure per AHA guidance. Worth discussing with a doctor, especially if it’s consistent across multiple readings.'],
    };
  }
  // High stage 1
  if (s >= 130 || d >= 80) {
    return {
      urgency: URGENCY.MONITOR,
      label: 'High blood pressure (Stage 1 range)',
      reasons: ['130-139/80-89 is Stage 1 high blood pressure per AHA guidance. Often managed with lifestyle changes, but worth mentioning to a doctor if it’s a consistent pattern.'],
    };
  }
  // Elevated
  if (s >= 120) {
    return {
      urgency: URGENCY.MONITOR,
      label: 'Elevated',
      reasons: ['120-129 systolic with diastolic under 80 is considered "elevated" — not yet high blood pressure, but worth watching.'],
    };
  }
  return { urgency: URGENCY.NONE, label: 'Normal range', reasons: [] };
}

// value in mg/dL. context: 'fasting' | 'post_meal' | 'random'
function classifyGlucose(value, context) {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) {
    return { urgency: URGENCY.NONE, label: 'Invalid reading', reasons: [] };
  }

  if (v < 54) {
    return {
      urgency: URGENCY.PROMPT,
      label: 'Severely low blood sugar',
      reasons: ['Below 54 mg/dL is considered severely low blood sugar (severe hypoglycemia) — treat right away per your care plan (e.g. fast-acting sugar) and contact a doctor; seek emergency care if confused, fainting, or unable to treat it yourself.'],
    };
  }
  if (v < 70) {
    return {
      urgency: URGENCY.SOON,
      label: 'Low blood sugar',
      reasons: ['Below 70 mg/dL is generally considered low blood sugar (hypoglycemia). If this keeps happening, it’s worth a doctor’s visit to review your routine or medication.'],
    };
  }

  if (context === 'fasting') {
    if (v >= 126) {
      return {
        urgency: URGENCY.SOON,
        label: 'In the diabetes range (fasting)',
        reasons: ['A fasting reading of 126 mg/dL or higher is in the range the ADA associates with diabetes. A single reading isn’t a diagnosis — but it’s worth getting confirmed by a doctor.'],
      };
    }
    if (v >= 100) {
      return {
        urgency: URGENCY.MONITOR,
        label: 'In the prediabetes range (fasting)',
        reasons: ['100-125 mg/dL fasting is in the range the ADA associates with prediabetes. Worth mentioning at your next checkup.'],
      };
    }
  } else {
    // post_meal or random
    if (v >= 200) {
      return {
        urgency: URGENCY.SOON,
        label: 'In the diabetes range',
        reasons: ['200 mg/dL or higher (post-meal/random) is in the range the ADA associates with diabetes. A single reading isn’t a diagnosis — but it’s worth getting confirmed by a doctor, sooner if you also have thirst, frequent urination, or fatigue.'],
      };
    }
    if (v >= 140) {
      return {
        urgency: URGENCY.MONITOR,
        label: 'In the prediabetes range',
        reasons: ['140-199 mg/dL (post-meal/random) is in the range the ADA associates with prediabetes. Worth mentioning at your next checkup.'],
      };
    }
  }

  return { urgency: URGENCY.NONE, label: 'Normal range', reasons: [] };
}

module.exports = { classifyBP, classifyGlucose };
