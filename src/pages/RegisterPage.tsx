import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import ChangeDialog from '../components/ChangeDialog'
import PayDialog from '../components/PayDialog'
import CartPanel from '../components/register/CartPanel'
import CategoryEntry, { type EnteredLine } from '../components/register/CategoryEntry'
import { useBackupDownload } from '../components/useBackupDownload'
import { loadBackupDue } from '../db/backup'
import { db } from '../db/db'
import { userMessage } from '../db/errors'
import { createCategorySale } from '../db/categorySales'
import { getSetting } from '../db/settings'
import { cartCount, cartLinesTotal } from '../lib/cart'
import { newId } from '../lib/id'
import { formatYen } from '../lib/money'
import { useCart } from '../state/CartContext'
import styles from './RegisterPage.module.css'

type Done = { saleNo: string; total: number; received: number; change: number }
type Toast = { text: string; warn: boolean }

/**
 * 会計画面(仕様書 §5 F2)。カテゴリーを選んで金額・割引・数量を入れ、会計に足していく。
 * 全部入れたら「会計」を押し、お預かりを電卓で入力して確定する。支払いは現金だけ。
 */
export default function RegisterPage() {
  // 最後のバックアップから7日以上たったら、上に注意を出す(仕様書 §5 F2)
  const backupDue = useLiveQuery(() => loadBackupDue(db), [])
  const backup = useBackupDownload()
  const taxRate = useLiveQuery(() => getSetting(db, 'taxRate'), [])
  /** スマホでカートを下から開いているか(仕様書 §10.1) */
  const [cartOpen, setCartOpen] = useState(false)
  const { lines, dispatch } = useCart()
  const [paying, setPaying] = useState(false)
  const [saving, setSaving] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.warn ? 3200 : 1800)
    return () => clearTimeout(timer)
  }, [toast])

  const total = cartLinesTotal(lines)
  const count = cartCount(lines)

  function addLine(entered: EnteredLine) {
    dispatch({ type: 'add', line: { id: newId(), ...entered } })
    setToast({ warn: false, text: `${entered.category} ${formatYen(entered.unitPriceIncl)}×${entered.qty} を追加しました` })
  }

  async function confirmSale(received: number) {
    if (saving) return
    setSaving(true)
    setPayError(null)
    try {
      const sale = await createCategorySale(db, {
        lines: lines.map((l) => ({
          category: l.category,
          listPriceIncl: l.listPriceIncl,
          qty: l.qty,
          discountPercent: l.discountPercent,
        })),
        received,
        expectedTotal: total,
      })
      dispatch({ type: 'clear' })
      setPaying(false)
      setCartOpen(false)
      setDone({ saleNo: sale.saleNo, total: sale.totalIncl, received: sale.received, change: sale.change })
    } catch (e) {
      // 保存できなかったときはカートを消さず、電卓の画面にエラーを出す
      setPayError(userMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.page}>
      {backupDue && (
        <div className={styles.backup} role="status">
          <p>
            <strong>バックアップを保存してください。</strong>
            {backupDue === 'never' ? 'まだ一度も保存していません。' : '最後の保存から7日以上たっています。'}
          </p>
          {backup.error && <p className="error">{backup.error}</p>}
          <button type="button" className="btn btn-sm" onClick={() => void backup.run()} disabled={backup.busy}>
            {backup.busy ? '保存しています…' : 'バックアップを保存'}
          </button>
        </div>
      )}
      <div className={styles.layout}>
        <CategoryEntry onAdd={addLine} />
        {/* PC・iPad では右側に常に表示。スマホでは「会計へ」を押したときだけ下から開く */}
        <div className={styles.cartArea} data-open={cartOpen}>
          <CartPanel
            lines={lines}
            total={total}
            taxRate={taxRate}
            onQtyChange={(line, qty) => dispatch({ type: 'setQty', id: line.id, qty })}
            onRemove={(line) => dispatch({ type: 'remove', id: line.id })}
            onClear={() => dispatch({ type: 'clear' })}
            onPay={() => {
              setPayError(null)
              setPaying(true)
            }}
            onClose={() => setCartOpen(false)}
          />
        </div>
      </div>
      {cartOpen && <div className={styles.scrim} onClick={() => setCartOpen(false)} aria-hidden="true" />}

      {/* スマホだけ:画面の下に合計と「会計へ」を固定する */}
      <div className={styles.checkoutBar}>
        <div className={styles.barTotal}>
          <span className="num">{formatYen(total)}</span>
          <small className="num">{count}点</small>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCartOpen(true)} disabled={lines.length === 0}>
          会計へ
        </button>
      </div>

      {paying && (
        <PayDialog
          total={total}
          busy={saving}
          error={payError}
          onCancel={() => setPaying(false)}
          onConfirm={({ received }) => void confirmSale(received)}
        />
      )}

      {done && <ChangeDialog {...done} onNext={() => setDone(null)} />}

      {/* スマホでカートを開いているときは、追加のお知らせは出さない(合計の上に重なるため)。在庫の警告は出す */}
      {toast && (toast.warn || !cartOpen) && (
        <div className={toast.warn ? `${styles.toast} ${styles.warn}` : styles.toast} role="status">
          {toast.text}
        </div>
      )}
    </section>
  )
}
