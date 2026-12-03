import { RefreshCw } from 'lucide-react'
import type { ConnectionState } from '../hooks/useAcademicData'
import { PageHeading } from '../components/Shared'

export function BarsImport({connection, sync, loadDemo}: {connection: ConnectionState; sync: (connect: boolean) => void; loadDemo: () => void}) {
  if (import.meta.env.MODE === 'pages') return <>
    <PageHeading title="Подключение БАРС">Веб-версия UniPilot с учебным примером.</PageHeading>
    <section className="card panel">
      <h2>Ведомость и расчёты</h2>
      <p className="connection-info" role="status">{connection.detail}</p>
      <p className="fine-print">Попробуйте расчёт автоматов на вымышленных оценках. Для личной ведомости запустите UniPilot на своём компьютере.</p>
      <div className="button-row">
        <button className="primary-button" type="button" onClick={loadDemo}>Загрузить учебный пример</button>
        <a className="secondary-button" href="http://127.0.0.1:4173/">Открыть локальный UniPilot</a>
      </div>
    </section>
  </>
  return <>
    <PageHeading title="Подключение БАРС">Оценки и контрольные мероприятия из личного кабинета МЭИ.</PageHeading>
    <section className="card panel">
      <h2>Учётная запись МЭИ</h2>
      <p className="fine-print">При первом подключении откроется отдельное окно БАРС. Введите данные на странице МЭИ, пройдите проверку и вернитесь сюда. Для сохранения сеанса отметьте «Запомнить меня» на странице БАРС. При обновлении UniPilot использует сохранённый сеанс в фоне. Окно откроется, если понадобится войти или выбрать ведомость.</p>
      <p className="connection-info" role="status">{connection.detail}</p>
      <button className="primary-button" disabled={connection.status === 'loading'} onClick={() => sync(true)}>
          <RefreshCw size={16}/>Подключить или обновить
        </button>
    </section>
  </>
}
