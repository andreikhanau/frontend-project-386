import { useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { apiClient } from '../api/client'
import { getPublicCallType, getPublicProfile, listPublicCallTypes } from '../api/generated'
import { useApiQuery } from '../api/useApiQuery'
import ButtonLink from '../components/ButtonLink'
import CallTypeSummary from '../components/CallTypeSummary'
import SlotPicker from '../components/SlotPicker'
import styles from './BookingPage.module.css'

const loadCallTypes = (signal: AbortSignal) => listPublicCallTypes({ client: apiClient, signal })
const loadProfile = (signal: AbortSignal) => getPublicProfile({ client: apiClient, signal })

function PublicProfile() {
  const { state, reload } = useApiQuery(loadProfile)

  if (state.status === 'loading') return null
  if (state.status === 'error') {
    return (
      <div className={styles.feedback}>
        <p role="alert">Не удалось загрузить профиль.</p>
        <button type="button" className={styles.button} onClick={reload}>Обновить профиль</button>
      </div>
    )
  }

  return (
    <div className={styles.profile}>
      <p className={styles.profileName}>{state.data.name}</p>
      {state.data.description && <p className={styles.text}>{state.data.description}</p>}
    </div>
  )
}

function CallTypeCatalog() {
  const { state, reload } = useApiQuery(loadCallTypes)

  return (
    <section className={styles.page}>
      <h1 className={styles.title}>Запись на звонок</h1>
      <PublicProfile />
      {state.status === 'loading' && <p role="status">Загружаем типы звонков…</p>}
      {state.status === 'error' && (
        <div className={styles.feedback}>
          <p role="alert">{state.message}</p>
          <button type="button" className={styles.button} onClick={reload}>Обновить список</button>
        </div>
      )}
      {state.status === 'ready' && (state.data.length === 0 ? (
        <p className={styles.text}>Пока нет доступных типов звонков.</p>
      ) : (
        <>
          <p className={styles.text}>Выберите тип звонка.</p>
          <ul className={styles.cards}>
            {state.data.map((callType) => (
              <li key={callType.id} className={styles.card}>
                <h2>{callType.title}</h2>
                <CallTypeSummary callType={callType} />
                <ButtonLink to={encodeURIComponent(callType.id)} ariaLabel={`Выбрать ${callType.title}`}>
                  Выбрать
                </ButtonLink>
              </li>
            ))}
          </ul>
        </>
      ))}
      <ButtonLink to="/" variant="secondary">На главную</ButtonLink>
    </section>
  )
}

function SelectedCallType({ callTypeId }: { readonly callTypeId: string }) {
  const load = useCallback((signal: AbortSignal) => getPublicCallType({
    client: apiClient,
    path: { callTypeId },
    signal,
  }), [callTypeId])
  const { state, reload } = useApiQuery(load)

  return (
    <section className={styles.page}>
      <h1 className={styles.title}>{state.status === 'ready' ? state.data.title : 'Запись на звонок'}</h1>
      {state.status === 'loading' && <p role="status">Загружаем тип звонка…</p>}
      {state.status === 'ready' && (
        <>
          <PublicProfile />
          <CallTypeSummary callType={state.data} />
          <SlotPicker callTypeId={callTypeId} />
        </>
      )}
      {state.status === 'error' && (
        <div className={styles.feedback}>
          <p role="alert">{state.message}</p>
          {state.responseStatus !== 404 && (
            <button type="button" className={styles.button} onClick={reload}>Повторить</button>
          )}
        </div>
      )}
      <ButtonLink to="/booking" variant="secondary">К типам звонков</ButtonLink>
    </section>
  )
}

function BookingPage() {
  const { callTypeId } = useParams()

  return callTypeId === undefined ? <CallTypeCatalog /> :
    <SelectedCallType key={callTypeId} callTypeId={callTypeId} />
}

export default BookingPage
