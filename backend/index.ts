import { createApp } from './app.js'
import { configurationFromEnv } from './calendarConfig.js'

const port = Number(process.env.PORT ?? 3001)

createApp({ configuration: configurationFromEnv() }).listen(port, () => {
  console.log(`API server is running on http://localhost:${port}`)
})
