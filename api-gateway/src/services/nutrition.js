'use strict';

/**
 * Các công thức dinh dưỡng dùng chung cho toàn hệ thống.
 *
 * - BMI = cân nặng (kg) / chiều cao (m)^2, phân loại theo chuẩn châu Á - Thái Bình Dương (WHO 2000)
 * - BMR theo Mifflin - St Jeor
 * - TDEE = BMR x hệ số vận động
 * - Chỉ tiêu calo/ngày = TDEE -/+ 7700 x tốc độ (kg/tuần) / 7, không thấp hơn BMR và mức sàn an toàn
 */

const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9
};

const ACTIVITY_LABELS = {
  sedentary: 'Ít vận động (ngồi nhiều)',
  light: 'Vận động nhẹ (1-3 buổi/tuần)',
  moderate: 'Vận động vừa (3-5 buổi/tuần)',
  active: 'Vận động nhiều (6-7 buổi/tuần)',
  very_active: 'Vận động rất nhiều / lao động nặng'
};

const KCAL_PER_KG = 7700;

// Chuẩn BMI cho người châu Á
const BMI_LEVELS = [
  { max: 18.5, key: 'underweight', label: 'Thiếu cân', advice: 'Nên tăng cân từ từ, ưu tiên đạm và tinh bột tốt.' },
  { max: 23, key: 'normal', label: 'Bình thường', advice: 'Cân nặng hợp lý, duy trì chế độ ăn hiện tại.' },
  { max: 25, key: 'overweight', label: 'Thừa cân', advice: 'Nên giảm nhẹ calo và tăng vận động.' },
  { max: 30, key: 'obese_1', label: 'Béo phì độ I', advice: 'Nên giảm cân, hạn chế đồ chiên, nước ngọt.' },
  { max: Infinity, key: 'obese_2', label: 'Béo phì độ II', advice: 'Nên giảm cân và tham khảo ý kiến bác sĩ.' }
];

const WEEKLY_RATES = {
  lose: [0.25, 0.5, 0.75, 1],
  gain: [0.25, 0.5],
  maintain: [0]
};

// Lịch ăn mẫu theo nhịp sinh hoạt. share = tỉ lệ calo của bữa.
const CHRONOTYPES = {
  early: {
    label: 'Thiên về buổi sáng',
    description: 'Dậy sớm (5h-6h), ngủ sớm (22h). Bữa sáng và trưa chiếm phần lớn calo.',
    wake: '05:30',
    sleep: '22:00',
    slots: [
      { key: 'breakfast', label: 'Bữa sáng', time: '06:30', share: 0.3, mealType: 'breakfast' },
      { key: 'lunch', label: 'Bữa trưa', time: '11:30', share: 0.35, mealType: 'lunch' },
      { key: 'snack_pm', label: 'Bữa phụ chiều', time: '15:30', share: 0.1, mealType: 'snack' },
      { key: 'dinner', label: 'Bữa tối', time: '18:00', share: 0.25, mealType: 'dinner' }
    ]
  },
  office: {
    label: 'Giờ hành chính',
    description: 'Dậy khoảng 6h30, ngủ khoảng 23h. Ba bữa chính và một bữa phụ chiều.',
    wake: '06:30',
    sleep: '23:00',
    slots: [
      { key: 'breakfast', label: 'Bữa sáng', time: '07:00', share: 0.25, mealType: 'breakfast' },
      { key: 'lunch', label: 'Bữa trưa', time: '12:00', share: 0.35, mealType: 'lunch' },
      { key: 'snack_pm', label: 'Bữa phụ chiều', time: '16:00', share: 0.1, mealType: 'snack' },
      { key: 'dinner', label: 'Bữa tối', time: '19:00', share: 0.3, mealType: 'dinner' }
    ]
  },
  night_owl: {
    label: 'Thiên về ban đêm',
    description: 'Ngủ muộn (1h), dậy muộn (8h-9h). Bữa đầu ngày dời muộn, có bữa khuya nhẹ.',
    wake: '08:30',
    sleep: '01:00',
    slots: [
      { key: 'breakfast', label: 'Bữa sáng muộn', time: '09:00', share: 0.25, mealType: 'breakfast' },
      { key: 'lunch', label: 'Bữa trưa', time: '13:00', share: 0.3, mealType: 'lunch' },
      { key: 'dinner', label: 'Bữa tối', time: '19:30', share: 0.3, mealType: 'dinner' },
      { key: 'late_snack', label: 'Bữa khuya nhẹ', time: '22:30', share: 0.15, mealType: 'snack' }
    ]
  },
  night_shift: {
    label: 'Làm ca đêm',
    description: 'Làm khoảng 22h-6h, ngủ ban ngày. Bữa chính trước ca, bữa nhẹ giữa ca và sau ca.',
    wake: '13:30',
    sleep: '07:30',
    slots: [
      { key: 'wake_meal', label: 'Bữa sau khi ngủ dậy', time: '14:00', share: 0.3, mealType: 'lunch' },
      { key: 'pre_shift', label: 'Bữa chính trước ca', time: '19:30', share: 0.35, mealType: 'dinner' },
      { key: 'mid_shift', label: 'Bữa nhẹ giữa ca', time: '01:30', share: 0.2, mealType: 'snack' },
      { key: 'post_shift', label: 'Bữa nhẹ sau ca', time: '06:30', share: 0.15, mealType: 'breakfast' }
    ]
  }
};

const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(Number(value) * factor) / factor;
}

function calcBmi(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm) / 100;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return round(w / (h * h), 1);
}

function bmiLevel(bmi) {
  if (bmi == null) return null;
  return BMI_LEVELS.find((level) => bmi < level.max);
}

function healthyWeightRange(heightCm) {
  const h = Number(heightCm) / 100;
  return {
    min: round(18.5 * h * h, 1),
    max: round(22.9 * h * h, 1)
  };
}

function calcBmr({ weight, height, age, gender }) {
  const base = 10 * Number(weight) + 6.25 * Number(height) - 5 * Number(age);
  if (gender === 'male') return round(base + 5);
  if (gender === 'female') return round(base - 161);
  return round(base - 78); // giá trị trung bình khi không chọn giới tính
}

function calcTdee(bmr, activityLevel) {
  return round(bmr * (ACTIVITY_FACTORS[activityLevel] || ACTIVITY_FACTORS.sedentary));
}

function suggestGoal(bmi, heightCm, weight) {
  const h = Number(heightCm) / 100;
  if (bmi < 18.5) {
    return { goalType: 'gain', targetWeight: round(20 * h * h, 1), weeklyRate: 0.25 };
  }
  if (bmi >= 23) {
    // Mục tiêu đầu tiên: về ngưỡng trên của BMI bình thường, tối đa giảm 10% cân nặng
    const target = Math.max(round(22.9 * h * h, 1), round(Number(weight) * 0.9, 1));
    return { goalType: 'lose', targetWeight: target, weeklyRate: 0.5 };
  }
  return { goalType: 'maintain', targetWeight: round(Number(weight), 1), weeklyRate: 0 };
}

function minCalories(gender) {
  return gender === 'male' ? 1500 : 1200;
}

function macroSplit(goalType, conditions = []) {
  const text = conditions.join(' ').toLowerCase();
  let split = goalType === 'lose'
    ? { protein: 0.25, carbs: 0.5, fat: 0.25 }
    : { protein: 0.2, carbs: 0.55, fat: 0.25 };

  if (/tiểu đường|tieu duong|đái tháo đường|diabetes/.test(text)) {
    split = { protein: 0.25, carbs: 0.45, fat: 0.3 };
  }
  return split;
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Chuẩn hóa lịch ăn: 2-6 bữa, giờ HH:MM, tổng tỉ lệ = 1.
 * Trả về { slots } hoặc { error }.
 */
function normalizeSchedule(slots) {
  if (!Array.isArray(slots) || slots.length < 2 || slots.length > 6) {
    return { error: 'Lịch ăn phải có từ 2 đến 6 bữa' };
  }

  const keys = new Set();
  const cleaned = [];

  for (const [index, slot] of slots.entries()) {
    if (!slot || typeof slot !== 'object') return { error: 'Bữa ăn không hợp lệ' };

    const label = typeof slot.label === 'string' ? slot.label.trim().slice(0, 40) : '';
    if (!label) return { error: `Bữa thứ ${index + 1} chưa có tên` };
    if (!isValidTime(slot.time)) return { error: `Giờ ăn của "${label}" phải có dạng HH:MM` };

    const mealType = VALID_MEAL_TYPES.includes(slot.mealType) ? slot.mealType : 'snack';
    let key = typeof slot.key === 'string' && /^[a-z0-9_]{2,30}$/.test(slot.key)
      ? slot.key
      : `slot_${index + 1}`;
    if (keys.has(key)) key = `${key}_${index + 1}`;
    keys.add(key);

    const share = Number(slot.share);
    cleaned.push({
      key,
      label,
      time: slot.time,
      mealType,
      share: Number.isFinite(share) && share > 0 ? share : 0
    });
  }

  let total = cleaned.reduce((sum, s) => sum + s.share, 0);
  if (total <= 0) {
    cleaned.forEach((s) => { s.share = 1 / cleaned.length; });
    total = 1;
  }
  cleaned.forEach((s) => { s.share = round(s.share / total, 3); });

  return { slots: cleaned };
}

/**
 * Tính toàn bộ kế hoạch cá nhân từ hồ sơ + lựa chọn người dùng.
 */
function buildPlan(input) {
  const {
    age, gender, height, weight, activityLevel,
    medicalConditions = [],
    chronotype = 'office',
    schedule,
    startDate = new Date()
  } = input;

  const bmi = calcBmi(weight, height);
  const level = bmiLevel(bmi);
  const bmr = calcBmr({ weight, height, age, gender });
  const tdee = calcTdee(bmr, activityLevel);
  const suggestion = suggestGoal(bmi, height, weight);

  let goalType = ['lose', 'maintain', 'gain'].includes(input.goalType)
    ? input.goalType
    : suggestion.goalType;

  let targetWeight = Number(input.targetWeight);
  if (!Number.isFinite(targetWeight) || targetWeight <= 0) {
    targetWeight = goalType === suggestion.goalType ? suggestion.targetWeight : Number(weight);
  }

  // Đồng bộ mục tiêu với cân nặng đích
  if (goalType === 'lose' && targetWeight >= Number(weight)) goalType = 'maintain';
  if (goalType === 'gain' && targetWeight <= Number(weight)) goalType = 'maintain';
  if (goalType === 'maintain') targetWeight = Number(weight);

  let weeklyRate = Number(input.weeklyRate);
  if (!WEEKLY_RATES[goalType].includes(weeklyRate)) {
    weeklyRate = goalType === 'maintain' ? 0 : (goalType === 'gain' ? 0.25 : 0.5);
  }

  const warnings = [];
  const dailyDelta = round((KCAL_PER_KG * weeklyRate) / 7);
  let dailyCalories = tdee;

  if (goalType === 'lose') dailyCalories = tdee - dailyDelta;
  if (goalType === 'gain') dailyCalories = tdee + dailyDelta;

  const floor = Math.max(bmr, minCalories(gender));
  if (goalType === 'lose' && dailyCalories < floor) {
    dailyCalories = floor;
    const actualRate = round(((tdee - floor) * 7) / KCAL_PER_KG, 2);
    warnings.push(
      `Tốc độ ${weeklyRate} kg/tuần cần ăn dưới mức an toàn (${floor} kcal). ` +
      `Hệ thống giữ ở ${floor} kcal, tương đương khoảng ${Math.max(actualRate, 0)} kg/tuần.`
    );
    weeklyRate = Math.max(actualRate, 0);
  }

  dailyCalories = round(dailyCalories / 10) * 10;

  const targetRange = healthyWeightRange(height);
  if (goalType === 'lose' && targetWeight < targetRange.min) {
    warnings.push(`Cân nặng đích thấp hơn mức khỏe mạnh (${targetRange.min} kg).`);
  }
  if (goalType === 'gain' && targetWeight > targetRange.max) {
    warnings.push(`Cân nặng đích cao hơn mức khỏe mạnh (${targetRange.max} kg).`);
  }

  const split = macroSplit(goalType, medicalConditions);
  const conditionsText = medicalConditions.join(' ').toLowerCase();
  const macros = {
    protein: round((dailyCalories * split.protein) / 4),
    carbs: round((dailyCalories * split.carbs) / 4),
    fat: round((dailyCalories * split.fat) / 9),
    fiber: 25,
    sugar: /tiểu đường|tieu duong|đái tháo đường|diabetes/.test(conditionsText) ? 25 : 50,
    sodium: /huyết áp|huyet ap|tăng huyết áp|hypertension/.test(conditionsText) ? 2000 : 2300
  };

  // Lịch ăn
  const template = CHRONOTYPES[chronotype] || CHRONOTYPES.office;
  let slots = template.slots;
  if (Array.isArray(schedule) && schedule.length) {
    const normalized = normalizeSchedule(schedule);
    if (!normalized.error) slots = normalized.slots;
  }
  const mealPlan = slots.map((slot) => ({
    ...slot,
    targetCalories: round((dailyCalories * slot.share) / 10) * 10
  }));

  // Lộ trình
  const diff = Math.abs(Number(weight) - targetWeight);
  const weeksToGoal = goalType === 'maintain' || weeklyRate <= 0
    ? 0
    : Math.ceil(diff / weeklyRate);

  const roadmap = [];
  if (weeksToGoal > 0) {
    const step = weeksToGoal <= 8 ? 1 : (weeksToGoal <= 24 ? 2 : 4);
    const start = new Date(startDate);
    for (let week = step; week < weeksToGoal + step && roadmap.length < 14; week += step) {
      const w = Math.min(week, weeksToGoal);
      const change = Math.min(weeklyRate * w, diff);
      const expected = goalType === 'lose'
        ? Number(weight) - change
        : Number(weight) + change;
      roadmap.push({
        week: w,
        date: toDateString(addDays(start, w * 7)),
        weight: round(expected, 1),
        bmi: calcBmi(expected, height)
      });
      if (w === weeksToGoal) break;
    }
  }

  return {
    bmi,
    bmiCategory: level ? level.key : null,
    bmiLabel: level ? level.label : null,
    bmiAdvice: level ? level.advice : null,
    healthyWeight: targetRange,
    bmr,
    tdee,
    activityLabel: ACTIVITY_LABELS[activityLevel] || ACTIVITY_LABELS.sedentary,
    suggestion,
    goalType,
    targetWeight: round(targetWeight, 1),
    weeklyRate,
    dailyCalories,
    dailyDelta: goalType === 'maintain' ? 0 : Math.abs(dailyCalories - tdee),
    macros,
    chronotype: CHRONOTYPES[chronotype] ? chronotype : 'office',
    chronotypeLabel: template.label,
    schedule: mealPlan,
    weeksToGoal,
    goalDate: weeksToGoal > 0
      ? toDateString(addDays(new Date(startDate), weeksToGoal * 7))
      : null,
    roadmap,
    warnings
  };
}

/**
 * Chọn bữa phù hợp với giờ hiện tại (HH:MM): bữa có giờ gần nhất trước/sau 2 tiếng.
 */
function currentSlot(slots, timeHHMM) {
  if (!slots || !slots.length) return null;
  const [h, m] = timeHHMM.split(':').map(Number);
  const now = h * 60 + m;
  let best = slots[0];
  let bestDistance = Infinity;
  for (const slot of slots) {
    const [sh, sm] = slot.time.split(':').map(Number);
    const t = sh * 60 + sm;
    let distance = Math.abs(now - t);
    distance = Math.min(distance, 1440 - distance);
    if (distance < bestDistance) {
      best = slot;
      bestDistance = distance;
    }
  }
  return best;
}

module.exports = {
  ACTIVITY_FACTORS,
  ACTIVITY_LABELS,
  BMI_LEVELS,
  CHRONOTYPES,
  WEEKLY_RATES,
  KCAL_PER_KG,
  calcBmi,
  bmiLevel,
  healthyWeightRange,
  calcBmr,
  calcTdee,
  suggestGoal,
  normalizeSchedule,
  buildPlan,
  currentSlot,
  toDateString,
  isValidTime
};
