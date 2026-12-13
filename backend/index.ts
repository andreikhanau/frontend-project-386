import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createApp } from './app.js'
import { configurationFromEnv } from './calendarConfig.js'

const port = Number(process.env.PORT ?? 3001)
const app = createApp({ configuration: configurationFromEnv() })

if (process.env.NODE_ENV === 'production') {
  const clientDirectory = new URL('../../dist/', import.meta.url)
  const index = fileURLToPath(new URL('index.html', clientDirectory))
  app.use(express.static(fileURLToPath(clientDirectory)))
  app.get('/{*path}', (req, res, next) => {
    if (extname(req.path) || !req.accepts('html')) {
      next()
      return
    }
    res.sendFile(index)
  })
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Server is running on port ${port}`)
})
