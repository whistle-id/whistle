import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { barPath, code128Modules, qrModules, qrPath, qrPayload } from '../utils/qr'

export interface LabelProduct {
  sku: string
  product_name: string
  barcode?: string | null
  location?: string | null
}

export function QrSvg({ text, size }: { text: string; size: number }) {
  const { n, d } = useMemo(() => {
    const m = qrModules(text)
    return { n: m.length, d: qrPath(m) }
  }, [text])
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} shapeRendering="crispEdges" role="img" aria-label={`QR ${text}`}>
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}

/** Barcode Code 128 dari teks (nomor SKU). Tidak tampil bila teks memuat karakter yang tak didukung. */
export function Code128Svg({ text, width, height }: { text: string; width: number; height: number }) {
  const bars = useMemo(() => {
    try { return code128Modules(text) } catch { return null }
  }, [text])
  if (!bars) return null
  return (
    <svg viewBox={`0 0 ${bars.length} 1`} width={width} height={height} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={`Barcode ${text}`}>
      <rect width={bars.length} height={1} fill="#fff" />
      <path d={barPath(bars)} fill="#000" />
    </svg>
  )
}

function Label({ p }: { p: LabelProduct }) {
  return (
    <div className="break-inside-avoid border border-slate-400 p-2" style={{ width: '7cm' }} data-testid="label">
      <div className="flex items-center gap-2">
        <QrSvg text={qrPayload(p)} size={80} />
        <div className="min-w-0 text-[11px] leading-tight">
          <p className="font-semibold">{p.product_name}</p>
          {p.location && <p>Lokasi: {p.location}</p>}
        </div>
      </div>
      <div className="mt-1 flex flex-col items-center">
        <Code128Svg text={qrPayload(p)} width={200} height={34} />
        <p className="font-mono text-[11px] tracking-wider">{p.sku}</p>
      </div>
    </div>
  )
}

/** Label QR berisi SKU untuk ditempel pada rak/barang. Cetak lewat dialog cetak browser (atau simpan PDF). */
export default function LabelModal({ products, onClose }: { products: LabelProduct[]; onClose: () => void }) {
  const [copies, setCopies] = useState('1')
  const n = Math.min(50, Math.max(1, Math.floor(Number(copies)) || 1))
  const labels = useMemo(() => products.flatMap((p) => Array.from({ length: n }, (_, i) => ({ p, key: `${p.sku}-${i}` }))), [products, n])

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Cetak label QR">
        <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
          <h3 className="text-lg font-semibold">Label QR ({products.length} barang)</h3>
          <p className="mt-1 text-xs text-slate-500">QR dan barcode (Code 128) berisi nomor SKU; keduanya dapat dibaca lewat menu scan di aplikasi ini.</p>
          <label className="mt-3 block text-sm">Jumlah salinan per barang (1–50)
            <input type="number" min="1" max="50" className="mt-1 w-28 rounded-md border border-slate-300 px-3 py-2 text-base" value={copies} onChange={(e) => setCopies(e.target.value)} />
          </label>
          <div className="mt-3 flex max-h-[45vh] flex-wrap gap-2 overflow-y-auto rounded bg-slate-50 p-2">
            {labels.slice(0, 12).map(({ p, key }) => <Label key={key} p={p} />)}
          </div>
          {labels.length > 12 && <p className="mt-1 text-xs text-slate-500">Pratinjau 12 label pertama; total yang dicetak {labels.length} label.</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2 text-sm">Tutup</button>
            <button type="button" onClick={() => window.print()} className="rounded-md bg-[#0b1f4d] px-4 py-2 text-sm font-semibold text-white">Cetak</button>
          </div>
        </div>
      </div>
      {createPortal(
        <div className="print-only" aria-hidden="true">
          <div className="flex flex-wrap gap-2">{labels.map(({ p, key }) => <Label key={key} p={p} />)}</div>
        </div>,
        document.body,
      )}
    </>
  )
}
