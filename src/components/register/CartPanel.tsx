import type { CartLine } from '../../lib/cart'
import { MAX_QTY } from '../../lib/categories'
import { formatYen, splitTax } from '../../lib/money'
import styles from './CartPanel.module.css'

type Props = {
  lines: CartLine[]
  total: number
  onQtyChange: (line: CartLine, qty: number) => void
  onRemove: (line: CartLine) => void
  onClear: () => void
  onPay: () => void
  /** 消費税率(%)。読み込み中は undefined */
  taxRate?: number
  /** スマホで下から開いたカートを閉じる(PC・iPad では「閉じる」は出ない) */
  onClose?: () => void
}

/** 会計画面の右側(スマホでは下から開く)。入れたものの一覧と合計、会計に進むボタン。 */
export default function CartPanel({ lines, total, onQtyChange, onRemove, onClear, onPay, taxRate, onClose }: Props) {
  const { tax, excl } = splitTax(total, taxRate)
  const count = lines.reduce((sum, l) => sum + l.qty, 0)

  return (
    <aside className={styles.cart} aria-label="お会計">
      <div className={styles.head}>
        <h2 className={styles.title}>お会計</h2>
        <div className={styles.headButtons}>
          <button type="button" className="btn btn-sm" onClick={onClear} disabled={lines.length === 0}>
            すべて取り消す
          </button>
          {onClose && (
            <button type="button" className={`btn btn-sm ${styles.close}`} onClick={onClose}>
              閉じる
            </button>
          )}
        </div>
      </div>

      <ul className={styles.list}>
        {lines.length === 0 ? (
          <li className={styles.empty}>
            カテゴリーと金額を入れて
            <br />
            「会計に追加」を押してください
          </li>
        ) : (
          lines.map((line) => (
            <li key={line.id} className={styles.line}>
              <div className={styles.info}>
                <b>
                  {line.category}
                  {line.discountPercent !== null && <span className="badge">{line.discountPercent}%割引</span>}
                </b>
                <span>
                  {line.discountPercent !== null && `定価 ${formatYen(line.listPriceIncl)} → `}
                  {formatYen(line.unitPriceIncl)} × {line.qty}
                </span>
              </div>
              <div className={`num ${styles.amount}`}>{formatYen(line.unitPriceIncl * line.qty)}</div>
              <div className={styles.qty}>
                <button type="button" onClick={() => onQtyChange(line, line.qty - 1)} disabled={line.qty <= 1} aria-label={`${line.category}の数量を1つ減らす`}>
                  −
                </button>
                <span className="num">{line.qty}</span>
                <button type="button" onClick={() => onQtyChange(line, line.qty + 1)} disabled={line.qty >= MAX_QTY} aria-label={`${line.category}の数量を1つ増やす`}>
                  ＋
                </button>
                <button type="button" className={styles.remove} onClick={() => onRemove(line)} aria-label={`${line.category} ${formatYen(line.unitPriceIncl)}を削除`}>
                  削除
                </button>
              </div>
            </li>
          ))
        )}
      </ul>

      <div className={styles.sum}>
        <div className={styles.row}>
          <span>点数</span>
          <span className="num">{count}点</span>
        </div>
        <div className={styles.row}>
          <span>税抜</span>
          <span className="num">{formatYen(excl)}</span>
        </div>
        <div className={styles.row}>
          <span>うち消費税({taxRate ?? '…'}%)</span>
          <span className="num">{formatYen(tax)}</span>
        </div>
        <div className={`${styles.row} ${styles.total}`}>
          <span>合計(税込)</span>
          <span className="num">{formatYen(total)}</span>
        </div>
      </div>

      <button type="button" className={`btn btn-primary ${styles.pay}`} onClick={onPay} disabled={lines.length === 0}>
        会計(お預かり金額を入力)
      </button>
    </aside>
  )
}
