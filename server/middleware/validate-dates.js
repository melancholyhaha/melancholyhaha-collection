import { assertDate, assertDateTime } from '../services/validate.js'

const DATE_ONLY = [
  'date', 'exam_date', 'start_date', 'end_date', 'expire_date',
  'target_date', 'node_date', 'next_charge_date'
]
const DATE_TIME = ['due_at']
// 说明：week_start / week_end 是周次数字，不在此列

const FIELD_LABEL = {
  date: '日期', exam_date: '考试日期', start_date: '开始日期', end_date: '结束日期',
  expire_date: '有效期', target_date: '目标日期', node_date: '节点日期',
  next_charge_date: '下次扣费日期', due_at: '截止时间'
}

export function validateDates(req, res, next) {
  const body = req.body
  if (!body || typeof body !== 'object') return next()
  try {
    for (const k of DATE_ONLY) {
      if (k in body && body[k] != null && body[k] !== '') assertDate(body[k], FIELD_LABEL[k] || k)
    }
    for (const k of DATE_TIME) {
      if (k in body && body[k] != null && body[k] !== '') assertDateTime(body[k], FIELD_LABEL[k] || k)
    }
    next()
  } catch (e) {
    res.status(e.statusCode || 400).json({ error: e.message })
  }
}