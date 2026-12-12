import type { CallType } from '../api/generated'
import styles from './CallTypeSummary.module.css'

function CallTypeSummary({ callType }: { readonly callType: CallType }) {
  return (
    <div className={styles.summary}>
      <p className={styles.duration}>{callType.durationMinutes} мин.</p>
      {callType.description && <p className={styles.description}>{callType.description}</p>}
    </div>
  )
}

export default CallTypeSummary
