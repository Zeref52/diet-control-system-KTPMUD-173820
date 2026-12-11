// Test đơn vị cho công thức dinh dưỡng (không cần CSDL)
const n = require('../src/services/nutrition');
const { portionsFor } = require('../src/db/portions');

describe('BMI theo chuẩn châu Á', () => {
  test('TC-BMI-1: 70 kg, 170 cm -> BMI 24.2, thừa cân', () => {
    const bmi = n.calcBmi(70, 170);
    expect(bmi).toBe(24.2);
    expect(n.bmiLevel(bmi).key).toBe('overweight');
  });

  test('TC-BMI-2: các ngưỡng 18.5 / 23 / 25 / 30', () => {
    expect(n.bmiLevel(18.4).key).toBe('underweight');
    expect(n.bmiLevel(18.5).key).toBe('normal');
    expect(n.bmiLevel(22.9).key).toBe('normal');
    expect(n.bmiLevel(23).key).toBe('overweight');
    expect(n.bmiLevel(25).key).toBe('obese_1');
    expect(n.bmiLevel(30).key).toBe('obese_2');
  });

  test('TC-BMI-3: dữ liệu sai -> null', () => {
    expect(n.calcBmi(0, 170)).toBeNull();
    expect(n.calcBmi(60, 'abc')).toBeNull();
    expect(n.bmiLevel(null)).toBeNull();
  });

  test('TC-BMI-4: khoảng cân nặng khỏe mạnh cho 160 cm', () => {
    expect(n.healthyWeightRange(160)).toEqual({ min: 47.4, max: 58.6 });
  });
});

describe('BMR / TDEE (Mifflin - St Jeor)', () => {
  test('TC-BMR-1: nam 20 tuổi, 70 kg, 170 cm -> 1668 kcal', () => {
    expect(n.calcBmr({ weight: 70, height: 170, age: 20, gender: 'male' })).toBe(1668);
  });

  test('TC-BMR-2: nữ 20 tuổi, 50 kg, 158 cm -> 1227 kcal', () => {
    expect(n.calcBmr({ weight: 50, height: 158, age: 20, gender: 'female' })).toBe(1227);
  });

  test('TC-BMR-3: TDEE vận động vừa = BMR x 1.55', () => {
    expect(n.calcTdee(1668, 'moderate')).toBe(2585);
    expect(n.calcTdee(1668, 'khong_ro')).toBe(2002);
  });
});

describe('Kế hoạch cá nhân', () => {
  const base = { age: 21, gender: 'male', height: 170, weight: 78, activityLevel: 'light', startDate: new Date('2026-12-10T00:00:00') };

  test('TC-PLAN-1: BMI 27 -> tự gợi ý giảm cân, calo = TDEE - 550', () => {
    const plan = n.buildPlan(base);
    expect(plan.bmiCategory).toBe('obese_1');
    expect(plan.goalType).toBe('lose');
    expect(plan.weeklyRate).toBe(0.5);
    expect(plan.dailyCalories).toBe(Math.round((plan.tdee - 550) / 10) * 10);
    expect(plan.weeksToGoal).toBeGreaterThan(0);
    expect(plan.roadmap[plan.roadmap.length - 1].weight).toBe(plan.targetWeight);
  });

  test('TC-PLAN-2: không cho ăn dưới mức an toàn', () => {
    const plan = n.buildPlan({ age: 20, gender: 'female', height: 155, weight: 60, activityLevel: 'sedentary', weeklyRate: 1, goalType: 'lose', targetWeight: 52 });
    expect(plan.dailyCalories).toBeGreaterThanOrEqual(1200);
    expect(plan.dailyCalories).toBeGreaterThanOrEqual(plan.bmr);
    expect(plan.warnings.length).toBeGreaterThan(0);
  });

  test('TC-PLAN-3: BMI thấp -> tăng cân', () => {
    const plan = n.buildPlan({ age: 20, gender: 'female', height: 165, weight: 45, activityLevel: 'light' });
    expect(plan.goalType).toBe('gain');
    expect(plan.dailyCalories).toBeGreaterThan(plan.tdee);
  });

  test('TC-PLAN-4: BMI bình thường -> giữ cân, không có lộ trình', () => {
    const plan = n.buildPlan({ age: 20, gender: 'male', height: 175, weight: 65, activityLevel: 'moderate' });
    expect(plan.goalType).toBe('maintain');
    expect(plan.weeksToGoal).toBe(0);
    expect(plan.roadmap).toEqual([]);
    expect(plan.dailyCalories).toBe(Math.round(plan.tdee / 10) * 10);
  });

  test('TC-PLAN-5: người thiên về đêm có bữa khuya, ca đêm có bữa giữa ca', () => {
    const owl = n.buildPlan({ ...base, chronotype: 'night_owl' });
    expect(owl.schedule.map((s) => s.key)).toContain('late_snack');
    const shift = n.buildPlan({ ...base, chronotype: 'night_shift' });
    expect(shift.schedule.map((s) => s.key)).toContain('mid_shift');
    const sum = shift.schedule.reduce((a, s) => a + s.share, 0);
    expect(sum).toBeCloseTo(1, 2);
  });

  test('TC-PLAN-6: mục tiêu mâu thuẫn được chỉnh lại (giảm cân nhưng đích cao hơn hiện tại)', () => {
    const plan = n.buildPlan({ ...base, goalType: 'lose', targetWeight: 90 });
    expect(plan.goalType).toBe('maintain');
    expect(plan.targetWeight).toBe(78);
  });

  test('TC-PLAN-7: tiểu đường giảm carb, huyết áp giảm natri', () => {
    const plan = n.buildPlan({ ...base, medicalConditions: ['Tiểu đường', 'Tăng huyết áp'] });
    expect(plan.macros.sugar).toBe(25);
    expect(plan.macros.sodium).toBe(2000);
  });
});

describe('Lịch ăn tự chọn', () => {
  test('TC-SCH-1: chuẩn hóa tỉ lệ về tổng 1', () => {
    const r = n.normalizeSchedule([
      { label: 'Sáng', time: '07:00', share: 1, mealType: 'breakfast' },
      { label: 'Tối', time: '19:00', share: 1, mealType: 'dinner' }
    ]);
    expect(r.slots.map((s) => s.share)).toEqual([0.5, 0.5]);
  });

  test('TC-SCH-2: báo lỗi giờ sai, quá ít bữa, thiếu tên', () => {
    expect(n.normalizeSchedule([{ label: 'A', time: '25:00' }, { label: 'B', time: '10:00' }]).error).toMatch(/HH:MM/);
    expect(n.normalizeSchedule([{ label: 'A', time: '07:00' }]).error).toMatch(/2 đến 6/);
    expect(n.normalizeSchedule([{ label: '', time: '07:00' }, { label: 'B', time: '10:00' }]).error).toMatch(/chưa có tên/);
  });

  test('TC-SCH-3: chọn bữa gần giờ hiện tại nhất (kể cả qua nửa đêm)', () => {
    const slots = n.CHRONOTYPES.night_shift.slots;
    expect(n.currentSlot(slots, '02:00').key).toBe('mid_shift');
    expect(n.currentSlot(slots, '19:00').key).toBe('pre_shift');
    expect(n.currentSlot(n.CHRONOTYPES.office.slots, '11:40').key).toBe('lunch');
  });
});

describe('Khẩu phần không cần cân', () => {
  test('TC-POR-1: phở -> bát, bánh mì -> ổ, cơm tấm -> suất', () => {
    expect(portionsFor({ name: 'Phở bò', category: 'Món nước', serving_size: 500 })[0]).toMatchObject({ unitName: '1 bát', grams: 500, isDefault: true });
    expect(portionsFor({ name: 'Bánh mì thịt', category: 'Món khô', serving_size: 200 })[0].unitName).toBe('1 ổ');
    expect(portionsFor({ name: 'Cơm tấm', category: 'Món khô', serving_size: 400 })[0].unitName).toBe('1 suất');
    expect(portionsFor({ name: 'Cơm trắng', category: 'Cơm', serving_size: 200 })[1]).toMatchObject({ unitName: '½ bát', grams: 100 });
  });
});
