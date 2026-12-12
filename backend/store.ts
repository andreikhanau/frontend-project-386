import type { CallType } from './generated/types.gen.js'
import type { Interval } from './slots.js'

export interface StoredBooking extends Interval {
  callTypeId: string
  guestName: string
  guestEmail: string
}

/**
 * Данные одного процесса в памяти.
 *
 * Проверка пересечений и добавление записи выполняются синхронно, без await
 * между ними, поэтому в однопоточном Node.js они атомарны.
 */
export function createStore() {
  return {
    callTypes: new Map<string, CallType>(),
    bookings: [] as StoredBooking[],
  }
}

export type Store = ReturnType<typeof createStore>
