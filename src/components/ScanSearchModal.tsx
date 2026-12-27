import { useEffect, useState } from 'react'
import BarcodeScanner from './BarcodeScanner'
import { extractFromQr } from '../utils/scanLogic'

/** Scan barcode/QR (kamera atau foto) lalu hasilnya dipakai sebagai kata kunci pencarian. */
export default function ScanSearchModal({ onResult, onClose }: { onResult: (code: string) => void; onClose: () => void }) {
  const [cameraDown, setCameraDown] = useState(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label="Scan untuk mencari barang">
      <div className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Scan untuk cari barang</h3>
          <button type="button" className="text-sm text-slate-600 underline" onClick={onClose}>Tutup</button>
        </div>
        <BarcodeScanner onDetected={(text) => { const code = extractFromQr(text); if (code) onResult(code) }} onCameraError={() => setCameraDown(true)} />
        {cameraDown && <p className="mt-2 text-sm text-slate-600">Kamera tidak tersedia: pilih foto kode lewat "Scan dari Foto" atau ketik di kolom pencarian.</p>}
      </div>
    </div>
  )
}
