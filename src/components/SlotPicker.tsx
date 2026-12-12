import { useCallback, useState } from 'react'
import { apiClient } from '../api/client'
import { listSlots, type BookingConfirmation, type CallType, type Slot } from '../api/generated'
import { useApiQuery } from '../api/useApiQuery'
import BookingForm from './BookingForm'
import ButtonLink from './ButtonLink'
import { dateLabel, intervalLabel, timeLabel } from './slotTime'
import styles from './SlotPicker.module.css'

interface SlotChoicesProps {
  readonly slots: Slot[]
  readonly chosenStart: string | undefined
  readonly onChoose: (start: string | undefined) => void
}

function SlotChoices({ slots, chosenStart, onChoose }: SlotChoicesProps) {
  const [chosenDate, setChosenDate] = useState<string>()
  const dates = [...new Set(slots.map(({ start }) => start.slice(0, 10)))].sort()
  const date = chosenDate && dates.includes(chosenDate) ? chosenDate : dates[0]
  const daySlots = slots.filter(({ start }) => start.startsWith(`${date}T`))
  const selected = daySlots.find(({ start }) => start === chosenStart)
  const startCounts = new Map<string, number>()
  for (const { start } of daySlots) {
    const localTime = timeLabel(start, false)
    startCounts.set(localTime, (startCounts.get(localTime) ?? 0) + 1)
  }

  return (
    <>
      <label className={styles.date}>
        Дата
        <select value={date} onChange={(event) => {
          setChosenDate(event.target.value)
          onChoose(undefined)
        }}>
          {dates.map((day) => <option key={day} value={day}>{dateLabel(day)}</option>)}
        </select>
      </label>
      <fieldset className={styles.slots}>
        <legend>Время в часовом поясе сервиса</legend>
        {daySlots.map(({ start }) => (
          <label key={start} className={styles.slot}>
            <input
              type="radio"
              name="call-slot"
              value={start}
              checked={chosenStart === start}
              onChange={() => onChoose(start)}
            />
            {timeLabel(start, (startCounts.get(timeLabel(start, false)) ?? 0) > 1)}
          </label>
        ))}
      </fieldset>
      {selected && (
        <p role="status" className={styles.selection}>
          Выбранное время — {intervalLabel(selected)}.
        </p>
      )}
    </>
  )
}

function Confirmation({ callType, confirmation }: {
  readonly callType: CallType
  readonly confirmation: BookingConfirmation
}) {
  return (
    <section className={styles.picker} aria-label="Подтверждение записи">
      <h2>Вы записаны на звонок</h2>
      <p role="status" className={styles.selection}>
        {callType.title}: {intervalLabel(confirmation)}.
      </p>
      <p>Время указано в часовом поясе сервиса.</p>
      <ButtonLink to="/booking" variant="secondary">К типам звонков</ButtonLink>
    </section>
  )
}

function SlotPicker({ callType }: { readonly callType: CallType }) {
  const callTypeId = callType.id
  const load = useCallback((signal: AbortSignal) => listSlots({
    client: apiClient,
    path: { callTypeId },
    signal,
  }), [callTypeId])
  const { state, reload } = useApiQuery(load)
  const [chosenStart, setChosenStart] = useState<string>()
  const [confirmation, setConfirmation] = useState<BookingConfirmation>()

  if (confirmation) return <Confirmation callType={callType} confirmation={confirmation} />

  function refreshSlots() {
    setChosenStart(undefined)
    reload()
  }

  return (
    <section className={styles.picker} aria-label="Выбор времени">
      <h2>Выберите время</h2>
      {state.status === 'loading' && <p role="status">Загружаем свободные слоты…</p>}
      {state.status === 'error' && (
        <>
          <p role="alert">{state.message}</p>
          {state.responseStatus !== 404 && <button type="button" onClick={refreshSlots}>Повторить</button>}
        </>
      )}
      {state.status === 'ready' && (state.data.length === 0 ? (
        <>
          <p role="status">В ближайшие 14 дней свободных слотов нет.</p>
          <button type="button" onClick={refreshSlots}>Обновить слоты</button>
        </>
      ) : <SlotChoices slots={state.data} chosenStart={chosenStart} onChoose={setChosenStart} />)}
      <BookingForm
        callTypeId={callTypeId}
        start={chosenStart}
        onBooked={setConfirmation}
        onSlotStale={refreshSlots}
      />
    </section>
  )
}

export default SlotPicker
