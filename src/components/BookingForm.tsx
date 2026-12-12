import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { apiClient } from '../api/client'
import {
  createBooking,
  type BookingConfirmation,
  type CreateBookingErrors,
  type FieldError,
} from '../api/generated'
import ButtonLink from './ButtonLink'
import styles from './SlotPicker.module.css'

type BookingErrorCode = CreateBookingErrors[keyof CreateBookingErrors]['error']['code']

type Submission =
  | { status: 'idle' | 'saving' }
  | { status: 'error'; message: string; code?: BookingErrorCode; details?: FieldError[] }

/** Ошибки, после которых выбранное время больше не годится и выдачу нужно обновить. */
const staleSlotCodes: ReadonlySet<string> = new Set<BookingErrorCode>([
  'SLOT_TAKEN',
  'SLOT_STARTED',
  'SLOT_OUTSIDE_WINDOW',
  'SLOT_OUTSIDE_WORKING_HOURS',
  'SLOT_OFF_GRID',
])

const fieldNames: Record<string, string> = {
  guestName: 'Имя',
  guestEmail: 'Email',
  start: 'Время',
  callTypeId: 'Тип звонка',
}

interface BookingFormProps {
  readonly callTypeId: string
  /** Начало выбранного слота или undefined, если время ещё не выбрано. */
  readonly start: string | undefined
  readonly onBooked: (confirmation: BookingConfirmation) => void
  /** Выбранное время устарело: нужно сбросить выбор и обновить слоты. */
  readonly onSlotStale: () => void
}

/**
 * Форма имени и email Гостя. Поля управляемые и живут, пока открыт тип звонка,
 * поэтому сохраняются при отказе сервера и обновлении слотов.
 */
function BookingForm({ callTypeId, start, onBooked, onSlotStale }: BookingFormProps) {
  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [submission, setSubmission] = useState<Submission>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || !start) return

    const controller = new AbortController()
    request.current = controller
    setSubmission({ status: 'saving' })

    try {
      const { data, error } = await createBooking({
        client: apiClient,
        signal: controller.signal,
        body: { callTypeId, start, guestName, guestEmail },
      })
      if (controller.signal.aborted) return

      if (data) {
        onBooked(data)
        return
      }

      const failure = error?.error
      setSubmission({
        status: 'error',
        message: failure?.message ?? 'Не удалось записаться на звонок.',
        code: failure?.code,
        details: failure && 'details' in failure ? failure.details : undefined,
      })
      if (failure && staleSlotCodes.has(failure.code)) onSlotStale()
    } catch {
      if (!controller.signal.aborted) {
        setSubmission({ status: 'error', message: 'Не удалось связаться с сервером.' })
      }
    } finally {
      request.current = null
    }
  }

  const saving = submission.status === 'saving'

  return (
    <form className={styles.form} onSubmit={handleSubmit} aria-label="Данные для записи">
      <label>
        Имя
        <input
          name="guestName"
          autoComplete="name"
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
        />
      </label>
      <label>
        Email
        <input
          name="guestEmail"
          type="email"
          autoComplete="email"
          value={guestEmail}
          onChange={(event) => setGuestEmail(event.target.value)}
        />
      </label>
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
          {submission.code && staleSlotCodes.has(submission.code) && (
            <p>Список свободного времени обновлён. Выберите другой слот.</p>
          )}
          {submission.code === 'CALL_TYPE_NOT_FOUND' && (
            <ButtonLink to="/booking" variant="secondary">Вернуться к типам звонков</ButtonLink>
          )}
        </div>
      )}
      {!start && <p className={styles.hint}>Сначала выберите время.</p>}
      <button type="submit" className={styles.submit} disabled={saving || !start}>
        {saving ? 'Записываем…' : 'Записаться'}
      </button>
    </form>
  )
}

export default BookingForm
