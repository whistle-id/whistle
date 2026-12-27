// Scan barcode/QR dari file gambar (foto/screenshot). Khusus browser: memakai canvas.
import { decodeLuminance, rgbaToLuminance } from './scanner'
import './scannerSetup' // memperbaiki pembaca UPC-E bawaan ZXing

export const IMAGE_NOT_READABLE =
  'Tidak ada barcode atau QR yang terbaca pada gambar ini. Pastikan gambar tajam dan kodenya terlihat utuh.'

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file)
    return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Berkas bukan gambar yang valid'))
    img.src = url
  })
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) }
}

/** Baca barcode/QR dari gambar. Mencoba beberapa ukuran karena gambar sangat besar kadang gagal terbaca. */
export async function decodeImageFile(file: File): Promise<{ text: string; format: string }> {
  if (!file.type.startsWith('image/')) throw new Error('Pilih berkas gambar (JPG, PNG, atau WebP)')
  const img = await loadBitmap(file)
  try {
    const longest = Math.max(img.width, img.height)
    const sizes = [...new Set([1600, 1000, 600].map((max) => Math.min(1, max / longest)))]
    for (const scale of sizes) {
      const w = Math.max(1, Math.round(img.width * scale))
      const h = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Browser tidak dapat memproses gambar')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img.source, 0, 0, w, h)
      try {
        return decodeLuminance(rgbaToLuminance(ctx.getImageData(0, 0, w, h).data, w, h), w, h)
      } catch {
        /* coba ukuran berikutnya */
      }
    }
  } finally {
    img.release()
  }
  throw new Error(IMAGE_NOT_READABLE)
}
