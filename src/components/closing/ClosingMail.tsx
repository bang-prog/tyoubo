import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import type { ClosingDay } from '../../db/closings'
import { db } from '../../db/db'
import { loadLedger } from '../../db/ledger'
import { getSetting } from '../../db/settings'
import { buildClosingMail, mailtoUrl } from '../../lib/closingMail'
import styles from './ClosingMail.module.css'

/**
 * 保存したレジ締めの内容を、メールアプリで送る(仕様書 §5 F4)。
 * ボタンを押すと、宛先・件名・本文を入れた状態でメールアプリが開く。送信はメールアプリで押す。
 */
export default function ClosingMail({ day }: { day: ClosingDay }) {
  const saved = day.saved
  const to = useLiveQuery(() => getSetting(db, 'reportEmail'), [])
  const ledger = useLiveQuery(() => loadLedger(db, 'date', day.businessDate), [day.businessDate])
  if (!saved) return null

  function send() {
    if (!saved || !ledger) return
    const mail = buildClosingMail({
      businessDate: day.businessDate,
      closing: saved,
      day: ledger.total,
      categories: ledger.categories,
    })
    // メールアプリに切り替わる。このアプリの画面はそのまま残る
    window.location.href = mailtoUrl(to ?? '', mail)
  }

  return (
    <div className={styles.mail}>
      <h3 className={styles.title}>売上をメールで送る</h3>
      <p className="hint">
        保存したレジ締めの内容を、メールアプリで開きます。送信はメールアプリで押してください。
        {to ? (
          <>
            {' '}
            宛先:<b>{to}</b>
          </>
        ) : (
          <>
            {' '}
            宛先は <Link to="/settings">設定</Link> で登録しておくと、自動で入ります。
          </>
        )}
      </p>
      <button type="button" className="btn btn-primary" onClick={send} disabled={!ledger}>
        メールで送る
      </button>
    </div>
  )
}
