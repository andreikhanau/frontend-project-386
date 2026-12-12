import { useEffect, useState } from 'react'

type QueryState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; responseStatus?: number }

type QueryResult<T> = {
  data?: T
  error?: { error: { message: string } }
  response?: Response
}

export function useApiQuery<T>(load: (signal: AbortSignal) => Promise<QueryResult<T>>) {
  const [state, setState] = useState<QueryState<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    load(controller.signal)
      .then(({ data, error, response }) => {
        if (controller.signal.aborted) return

        if (data !== undefined) {
          setState({ status: 'ready', data })
        } else {
          setState({
            status: 'error',
            message: error?.error?.message ??
              (response ? 'Не удалось получить данные.' : 'Не удалось связаться с сервером.'),
            responseStatus: response?.status,
          })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: 'Не удалось связаться с сервером.' })
        }
      })

    return () => controller.abort()
  }, [load, attempt])

  function reload() {
    setState({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  return { state, reload }
}
