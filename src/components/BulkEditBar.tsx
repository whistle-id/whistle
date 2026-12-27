import { useState } from 'react'
import type { BulkChanges } from '../services/products'

const input = 'w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm'

/** Menyusun perubahan massal dari isian formulir. Isian kosong = kolom tidak diubah. */
export function buildBulkChanges(f: { category: string; brand: string; location: string; unit: string; status: string; barcodeFromSku: boolean }): BulkChanges {
  const c: BulkChanges = {}
  if (f.category.trim()) c.category = f.category.trim()
  if (f.brand.trim()) c.brand = f.brand.trim()
  if (f.location.trim()) c.location = f.location.trim()
  if (f.unit.trim()) c.unit = f.unit.trim()
  if (f.status === 'active') c.is_active = true
  if (f.status === 'inactive') c.is_active = false
  if (f.barcodeFromSku) c.barcode_from_sku = true
  return c
}

/** Panel edit massal untuk barang yang dipilih. */
export default function BulkEditBar({ count, categories, busy, onApply, onClear }: {
  count: number
  categories: string[]
  busy: boolean
  onApply: (changes: BulkChanges) => void
  onClear: () => void
}) {
  const [f, setF] = useState({ category: '', brand: '', location: '', unit: '', status: '', barcodeFromSku: false })
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }))

  function apply() {
    const changes = buildBulkChanges(f)
    if (Object.keys(changes).length === 0) return setErr('Isi minimal satu kolom yang ingin diubah')
    setErr(null)
    onApply(changes)
  }

  return (
    <div className="space-y-2 rounded-lg border border-sky-300 bg-sky-50 p-3" role="region" aria-label="Edit massal">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{count.toLocaleString('id-ID')} barang dipilih</p>
        <button type="button" className="text-sm text-slate-600 underline" onClick={onClear}>Batal pilih</button>
      </div>
      <p className="text-xs text-slate-600">Kolom yang dibiarkan kosong tidak diubah. Nama, SKU, stok, dan nilai persediaan tidak terpengaruh.</p>
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <label className="text-xs">Kategori baru<input list="bulk-kategori" className={input} value={f.category} onChange={(e) => set('category', e.target.value)} /></label>
        <datalist id="bulk-kategori">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <label className="text-xs">Merek baru<input className={input} value={f.brand} onChange={(e) => set('brand', e.target.value)} /></label>
        <label className="text-xs">Lokasi baru<input className={input} value={f.location} onChange={(e) => set('location', e.target.value)} /></label>
        <label className="text-xs">Satuan baru<input className={input} value={f.unit} onChange={(e) => set('unit', e.target.value)} /></label>
        <label className="text-xs">Status
          <select className={input} value={f.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Tidak diubah</option>
            <option value="active">Aktifkan</option>
            <option value="inactive">Nonaktifkan</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.barcodeFromSku} onChange={(e) => set('barcodeFromSku', e.target.checked)} />
        Isi barcode dengan nomor SKU (hanya barang yang belum punya barcode)
      </label>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <button type="button" disabled={busy} onClick={apply} className="rounded-md bg-[#0b1f4d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? 'Menyimpan…' : 'Terapkan ke barang terpilih'}
      </button>
    </div>
  )
}
