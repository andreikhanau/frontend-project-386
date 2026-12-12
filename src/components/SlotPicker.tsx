import { useCallback, useState } from 'react'
import { apiClient } from '../api/client'
import { listSlots, type Slot } from '../api/generated'
import { useApiQuery } from '../api/useApiQuery'
import styles from './SlotPicker.module.css'

const formatDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

function dateLabel(date: string) {
  // The API already converted the slot to the service's time zone.
  return formatDate.format(new Date(`${date}T00:00:00Z`))
}

function timeLabel(timestamp: string, showOffset: boolean) {
  const time = timestamp.slice(11, 16)
  const offset = timestamp.endsWith('Z') ? '+00:00' : timestamp.slice(-6)
  return showOffset ? `${time} UTC${offset}` : time
}

function SlotChoices({ slots }: { readonly slots: Slot[] }) {
  const [chosenDate, setChosenDate] = useState<string>()
  const [chosenStart, setChosenStart] = useState<string>()
  const dates = [...new Set(slots.map(({ start }) => start.slice(0, 10)))].sort()
  const date = chosenDate ?? dates[0]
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
          setChosenStart(undefined)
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
              onChange={() => setChosenStart(start)}
            />
            {timeLabel(start, (startCounts.get(timeLabel(start, false)) ?? 0) > 1)}
          </label>
        ))}
      </fieldset>
      {selected && (
        <p role="status" className={styles.selection}>
          Выбранное время — {dateLabel(date)}, {timeLabel(selected.start, true)}.
        </p>
      )}
    </>
  )
}

function SlotPicker({ callTypeId }: { readonly callTypeId: string }) {
  const load = useCallback((signal: AbortSignal) => listSlots({
    client: apiClient,
    path: { callTypeId },
    signal,
  }), [callTypeId])
  const { state, reload } = useApiQuery(load)

  return (
    <section className={styles.picker} aria-label="Выбор времени">
      <h2>Выберите время</h2>
      {state.status === 'loading' && <p role="status">Загружаем свободные слоты…</p>}
      {state.status === 'error' && (
        <>
          <p role="alert">{state.message}</p>
          {state.responseStatus !== 404 && <button type="button" onClick={reload}>Повторить</button>}
        </>
      )}
      {state.status === 'ready' && (state.data.length === 0 ? (
        <>
          <p role="status">В ближайшие 14 дней свободных слотов нет.</p>
          <button type="button" onClick={reload}>Обновить слоты</button>
        </>
      ) : <SlotChoices slots={state.data} />)}
    </section>
  )
}

export default SlotPicker
