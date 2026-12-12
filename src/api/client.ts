import { createClient } from './generated/client'

export const apiClient = createClient({
  baseUrl: window.location.origin,
})
