// 饮食营养目标计算（纯函数，便于测试）

// 按身高体重估算：BMR(Mifflin-St Jeor 中性 30 岁) × 1.55；增肌 +300 / 减脂 -450（保底 BMR×1.1）
// 蛋白按理想体重（BMI>25 时用 22×身高²）避免超重人群蛋白目标虚高；脂肪 25% 热量，碳水吃剩余
export function calcGoals(mode, opts = {}) {
  const w = Number(opts.weight ?? 60) || 60
  const h = Number(opts.height ?? 170) || 170
  const hM = h / 100
  const bmi = w / (hM * hM)
  const idealW = bmi > 25 ? 22 * hM * hM : w
  const protein = (mode === 'loss' ? 1.8 : 1.6) * idealW
  const bmr = 10 * w + 6.25 * h - 5 * 30 + 5
  const tdee = Math.round(bmr * 1.55)
  let calories = mode === 'loss' ? tdee - 450 : tdee + 300
  if (mode === 'loss') calories = Math.max(calories, Math.round(bmr * 1.1))
  const fat = Math.round((calories * 0.25) / 9)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return {
    target_calories: Math.round(calories),
    target_protein: Math.round(protein * 10) / 10,
    target_carbs: carbs,
    target_fat: fat,
    bmi: Math.round(bmi * 10) / 10,
    ideal_w: Math.round(idealW)
  }
}

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack']
export const MEAL_NAMES = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }

// 常见食物库（每 100g，参考中国食物成分表常见值）
export const COMMON_FOODS = [
  { name: '米饭', calories: 116, protein: 2.6, carbs: 25.9, fat: 0.3 },
  { name: '馒头', calories: 223, protein: 7, carbs: 47, fat: 1.1 },
  { name: '全麦面包', calories: 246, protein: 9, carbs: 41, fat: 3.4 },
  { name: '鸡胸肉', calories: 133, protein: 24.6, carbs: 0, fat: 3.2 },
  { name: '鸡腿肉（去皮）', calories: 146, protein: 20, carbs: 0, fat: 5.2 },
  { name: '牛腱子', calories: 143, protein: 20.3, carbs: 0, fat: 6 },
  { name: '猪里脊', calories: 155, protein: 20.2, carbs: 0, fat: 7.9 },
  { name: '三文鱼', calories: 208, protein: 20.4, carbs: 0, fat: 13.4 },
  { name: '虾仁', calories: 93, protein: 20.3, carbs: 0.9, fat: 1.4 },
  { name: '鸡蛋（全蛋）', calories: 144, protein: 13.3, carbs: 1.1, fat: 8.6 },
  { name: '蛋清', calories: 60, protein: 11.6, carbs: 0.7, fat: 0.1 },
  { name: '牛奶（全脂）', calories: 65, protein: 3.3, carbs: 4.9, fat: 3.3 },
  { name: '酸奶（无糖）', calories: 59, protein: 3.5, carbs: 4.7, fat: 3 },
  { name: '豆腐（北）', calories: 116, protein: 12.2, carbs: 4.2, fat: 6.5 },
  { name: '豆浆（无糖）', calories: 31, protein: 3, carbs: 1.8, fat: 1.6 },
  { name: '西兰花', calories: 36, protein: 4.1, carbs: 4.3, fat: 0.6 },
  { name: '番茄', calories: 20, protein: 0.9, carbs: 4, fat: 0.2 },
  { name: '生菜', calories: 16, protein: 1.3, carbs: 2, fat: 0.3 },
  { name: '红薯', calories: 99, protein: 1.1, carbs: 24.7, fat: 0.2 },
  { name: '土豆', calories: 81, protein: 2.6, carbs: 17.8, fat: 0.2 },
  { name: '燕麦片（干）', calories: 377, protein: 15, carbs: 66, fat: 6.7 },
  { name: '意面（干）', calories: 358, protein: 12.5, carbs: 73, fat: 1.1 },
  { name: '香蕉', calories: 93, protein: 1.4, carbs: 22, fat: 0.2 },
  { name: '苹果', calories: 53, protein: 0.4, carbs: 13.5, fat: 0.2 },
  { name: '乳清蛋白粉（一勺30g）', calories: 120, protein: 24, carbs: 3, fat: 1.5 },
  { name: '花生酱', calories: 594, protein: 25, carbs: 20, fat: 50 },
  { name: '坚果（混合）', calories: 607, protein: 20, carbs: 20, fat: 54 },
  { name: '奶茶（全糖）', calories: 55, protein: 1.2, carbs: 9.5, fat: 2 }
]