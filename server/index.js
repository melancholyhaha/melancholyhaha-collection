import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getDb, DATA_DIR, UPLOADS_DIR, ROOT } from './db/index.js'
import { validateDates } from './middleware/validate-dates.js'
import settingsRoutes from './routes/settings.js'
import remindersRoutes from './routes/reminders.js'
import aiRoutes from './routes/ai.js'
import timetableRoutes from './routes/timetable.js'
import todoRoutes from './routes/todo.js'
import financeRoutes from './routes/finance.js'
import studyRoutes from './routes/study.js'
import fitnessRoutes from './routes/fitness.js'
import dietRoutes from './routes/diet.js'
import entertainmentRoutes from './routes/entertainment.js'
import momRoutes from './routes/mom.js'
import stuffRoutes from './routes/stuff.js'
import diaryRoutes from './routes/diary.js'
import dashboardRoutes from './routes/dashboard.js'
import collectionsRoutes from './routes/collections.js'

import searchRoutes from './routes/search.js'
import stickersRoutes from './routes/stickers.js'
import agendaRoutes from './routes/agenda.js'
import wallpaperRoutes from './routes/wallpaper.js'

export function createApp() {
  const app = express()
  app.use(express.json({ limit: '30mb' }))
  app.use(validateDates)
  getDb()

  app.get('/api/health', (req, res) => res.json({ ok: true, app: 'life-manager' }))
  app.use('/api/settings', settingsRoutes)
  app.use('/api/reminders', remindersRoutes)
  app.use('/api/ai', aiRoutes)
  app.use('/api/timetable', timetableRoutes)
  app.use('/api/todo', todoRoutes)
  app.use('/api/finance', financeRoutes)
  app.use('/api/study', studyRoutes)
  app.use('/api/fitness', fitnessRoutes)
  app.use('/api/diet', dietRoutes)
  app.use('/api/entertainment', entertainmentRoutes)
  app.use('/api/mom', momRoutes)
  app.use('/api/stuff', stuffRoutes)
  app.use('/api/diary', diaryRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/collections', collectionsRoutes)

  app.use('/api/search', searchRoutes)
  app.use('/api/stickers', stickersRoutes)
  app.use('/api/agenda', agendaRoutes)
  app.use('/api/wallpaper', wallpaperRoutes)
  app.use('/uploads', express.static(UPLOADS_DIR))

  const dist = path.join(ROOT, 'web', 'dist')
  if (fs.existsSync(dist)) {
    app.use(express.static(dist))
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
        return res.sendFile(path.join(dist, 'index.html'))
      }
      next()
    })
  }
  return app
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const port = Number(process.env.PORT || 3000)
  createApp().listen(port, () => {
    fs.appendFileSync(path.join(DATA_DIR, 'server.log'), `${new Date().toISOString()} 已启动: http://localhost:${port}\n`)
    console.log(`life-manager 已启动: http://localhost:${port}`)
  })
}