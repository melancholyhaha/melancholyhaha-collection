// 饮食营养目标计算（纯函数，便于测试）

// 目标热量/蛋白质：TDEE ≈ 体重×33；增肌 +200 / 蛋白 1.6g/kg；减脂 -400 / 蛋白 1.8g/kg
export function calcGoals(mode, weightKg) {
  const w = Number(weightKg) || 60
  const tdee = Math.round(w * 33)
  if (mode === 'loss') {
    return { target_calories: Math.round(tdee - 400), target_protein: Math.round(w * 1.8 * 10) / 10 }
  }
  return { target_calories: Math.round(tdee + 200), target_protein: Math.round(w * 1.6 * 10) / 10 }
}

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack']
export const MEAL_NAMES = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }

// 常见食物库（每 100g）
export const COMMON_FOODS = [
  { name: '米饭', calories: 116, protein: 2.6 },
  { name: '馒头', calories: 223, protein: 7 },
  { name: '全麦面包', calories: 246, protein: 9 },
  { name: '鸡胸肉', calories: 133, protein: 24.6 },
  { name: '鸡腿肉（去皮）', calories: 146, protein: 20 },
  { name: '牛腱子', calories: 143, protein: 20.3 },
  { name: '猪里脊', calories: 155, protein: 20.2 },
  { name: '三文鱼', calories: 208, protein: 20.4 },
  { name: '虾仁', calories: 93, protein: 20.3 },
  { name: '鸡蛋（全蛋）', calories: 144, protein: 13.3 },
  { name: '蛋清', calories: 60, protein: 11.6 },
  { name: '牛奶（全脂）', calories: 65, protein: 3.3 },
  { name: '酸奶（无糖）', calories: 59, protein: 3.5 },
  { name: '豆腐（北）', calories: 116, protein: 12.2 },
  { name: '豆浆（无糖）', calories: 31, protein: 3 },
  { name: '西兰花', calories: 36, protein: 4.1 },
  { name: '番茄', calories: 20, protein: 0.9 },
  { name: '生菜', calories: 16, protein: 1.3 },
  { name: '红薯', calories: 99, protein: 1.1 },
  { name: '土豆', calories: 81, protein: 2.6 },
  { name: '燕麦片（干）', calories: 377, protein: 15 },
  { name: '意面（干）', calories: 358, protein: 12.5 },
  { name: '香蕉', calories: 93, protein: 1.4 },
  { name: '苹果', calories: 53, protein: 0.4 },
  { name: '乳清蛋白粉（一勺30g）', calories: 120, protein: 24 },
  { name: '花生酱', calories: 594, protein: 25 },
  { name: '坚果（混合）', calories: 607, protein: 20 },
  { name: '奶茶（全糖）', calories: 55, protein: 1.2 }
]