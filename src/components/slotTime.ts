const formatDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** Местная дата сервиса из метки RFC 3339, например «понедельник, 14 декабря». */
export function dateLabel(timestamp: string) {
  // API уже перевёл время в часовой пояс сервиса: берём дату из строки как есть.
  return formatDate.format(new Date(`${timestamp.slice(0, 10)}T00:00:00Z`))
}

export function offsetLabel(timestamp: string) {
  return `UTC${timestamp.endsWith('Z') ? '+00:00' : timestamp.slice(-6)}`
}

/** Местное время сервиса, при необходимости со смещением UTC. */
export function timeLabel(timestamp: string, showOffset = false) {
  const time = timestamp.slice(11, 16)
  return showOffset ? `${time} ${offsetLabel(timestamp)}` : time
}

/** Интервал записи: «понедельник, 14 декабря, 09:00–09:30 (UTC+01:00)». */
export function intervalLabel({ start, end }: { start: string; end: string }) {
  const sameOffset = offsetLabel(start) === offsetLabel(end)
  return sameOffset
    ? `${dateLabel(start)}, ${timeLabel(start)}–${timeLabel(end)} (${offsetLabel(start)})`
    : `${dateLabel(start)}, ${timeLabel(start, true)} – ${timeLabel(end, true)}`
}
