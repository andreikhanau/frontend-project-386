import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { apiClient } from '../api/client'
import {
  createCallType,
  listOwnerBookings,
  listOwnerCallTypes,
  type CallType,
  type FieldError,
} from '../api/generated'
import { useApiQuery } from '../api/useApiQuery'
import CallTypeSummary from '../components/CallTypeSummary'
import { intervalLabel } from '../components/slotTime'
import styles from './OwnerPage.module.css'

const loadCallTypes = (signal: AbortSignal) => listOwnerCallTypes({ client: apiClient, signal })
const loadBookings = (signal: AbortSignal) => listOwnerBookings({ client: apiClient, signal })

function OwnerBookings({ callTypes }: { readonly callTypes: readonly CallType[] }) {
  const { state, reload } = useApiQuery(loadBookings)
  const titles = new Map(callTypes.map(({ id, title }) => [id, title]))

  return (
    <section className={styles.panel} aria-labelledby="owner-bookings">
      <h2 id="owner-bookings">Предстоящие записи</h2>
      {state.status === 'loading' && <p role="status">Загружаем записи…</p>}
      {state.status === 'error' && (
        <>
          <p role="alert" className={styles.error}>{state.message}</p>
          <button type="button" onClick={reload}>Обновить записи</button>
        </>
      )}
      {state.status === 'ready' && (state.data.length === 0 ? (
        <p>Записей пока нет.</p>
      ) : (
        <ul className={styles.list}>
          {state.data.map((booking) => (
            <li key={booking.start}>
              <h3>{titles.get(booking.callTypeId) ?? booking.callTypeId}</h3>
              <p>{intervalLabel(booking)}</p>
              <p>{booking.guestName}, <a href={`mailto:${booking.guestEmail}`}>{booking.guestEmail}</a></p>
            </li>
          ))}
        </ul>
      ))}
    </section>
  )
}

type Submission =
  | { status: 'idle' | 'saving' | 'saved' }
  | { status: 'error'; message: string; details?: FieldError[] }

const fieldNames: Record<string, string> = {
  id: 'Идентификатор',
  title: 'Название',
  description: 'Описание',
  durationMinutes: 'Длительность',
}

function OwnerPage() {
  const { state, reload } = useApiQuery(loadCallTypes)
  const [submission, setSubmission] = useState<Submission>({ status: 'idle' })
  const saveRequest = useRef<AbortController | null>(null)

  useEffect(() => () => saveRequest.current?.abort(), [])

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saveRequest.current) return

    const form = event.currentTarget
    const fields = new FormData(form)
    const duration = String(fields.get('durationMinutes'))
    const description = String(fields.get('description'))
    const controller = new AbortController()
    saveRequest.current = controller
    setSubmission({ status: 'saving' })

    try {
      const { data, error } = await createCallType({
        client: apiClient,
        signal: controller.signal,
        body: {
          id: String(fields.get('id')),
          title: String(fields.get('title')),
          durationMinutes: duration === '' ? Number.NaN : Number(duration),
          ...(description === '' ? {} : { description }),
        },
      })
      if (controller.signal.aborted) return

      if (data) {
        form.reset()
        setSubmission({ status: 'saved' })
        reload()
      } else {
        const failure = error?.error
        setSubmission({
          status: 'error',
          message: failure?.message ?? 'Не удалось создать тип звонка.',
          details: failure?.code === 'VALIDATION_FAILED' ? failure.details : undefined,
        })
      }
    } catch {
      if (!controller.signal.aborted) {
        setSubmission({ status: 'error', message: 'Не удалось связаться с сервером.' })
      }
    } finally {
      saveRequest.current = null
    }
  }

  return (
    <section className={styles.page}>
      <h1>Типы звонков</h1>
      <div className={styles.columns}>
        <section className={styles.panel}>
          <h2>Создать тип звонка</h2>
          <form className={styles.form} onSubmit={handleSubmit}>
            <label>
              Название
              <input name="title" />
            </label>
            <label>
              Идентификатор
              <input name="id" aria-describedby="call-type-id-hint" autoCapitalize="none" spellCheck={false} />
            </label>
            <p id="call-type-id-hint" className={styles.hint}>
              Часть адреса страницы записи: строчные латинские буквы, цифры и дефисы, например intro-call.
            </p>
            <label>
              Описание
              <textarea name="description" rows={3} />
            </label>
            <label>
              Длительность, мин.
              <input name="durationMinutes" type="number" step="any" />
            </label>
            <button type="submit" disabled={submission.status === 'saving'}>
              {submission.status === 'saving' ? 'Сохраняем…' : 'Создать'}
            </button>
            {submission.status === 'saved' && <p role="status">Тип звонка создан.</p>}
            {submission.status === 'error' && (
              <div role="alert" className={styles.error}>
                <p>{submission.message}</p>
                {submission.details && submission.details.length > 0 && (
                  <ul>
                    {submission.details.map(({ field, message }, index) => (
                      <li key={`${field}-${index}`}>{fieldNames[field] ?? field}. {message}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </form>
        </section>
        <section className={styles.panel}>
          <h2>Созданные типы</h2>
          {state.status === 'loading' && <p role="status">Загружаем типы звонков…</p>}
          {state.status === 'error' && (
            <>
              <p role="alert" className={styles.error}>{state.message}</p>
              <button type="button" onClick={reload}>Обновить список</button>
            </>
          )}
          {state.status === 'ready' && (state.data.length === 0 ? (
            <p>Созданных типов пока нет.</p>
          ) : (
            <ul className={styles.list}>
              {state.data.map((callType) => (
                <li key={callType.id}>
                  <h3>{callType.title}</h3>
                  <CallTypeSummary callType={callType} />
                </li>
              ))}
            </ul>
          ))}
        </section>
      </div>
      <OwnerBookings callTypes={state.status === 'ready' ? state.data : []} />
    </section>
  )
}

export default OwnerPage
