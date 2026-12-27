import { BarcodeFormat, EncodeHintType, QRCodeWriter } from '@zxing/library'

/** Isi QR pada label barang: SKU (unik dan selalu ada); scanner aplikasi mencari barang dari SKU atau barcode. */
export function qrPayload(p: { sku: string }): string {
  return p.sku.trim()
}

/** Matriks modul QR (true = gelap) sudah termasuk zona tenang 4 modul, koreksi galat M. */
export function qrModules(text: string): boolean[][] {
  if (!text) throw new Error('Isi QR tidak boleh kosong')
  const hints = new Map<EncodeHintType, unknown>([[EncodeHintType.ERROR_CORRECTION, 'M']])
  const m = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 1, 1, hints as never)
  const rows: boolean[][] = []
  for (let y = 0; y < m.getHeight(); y++) {
    const row: boolean[] = []
    for (let x = 0; x < m.getWidth(); x++) row.push(m.get(x, y))
    rows.push(row)
  }
  return rows
}

/** Path SVG (satuan modul) untuk semua modul gelap. */
export function qrPath(modules: boolean[][]): string {
  let d = ''
  modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x} ${y}h1v1h-1z` }))
  return d
}

// Pola lebar (bar, spasi, ...) simbol Code 128 nilai 0-105; Start B = 104. Penghenti = 2331112.
const C128 = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232"
]
const C128_STOP = '2331112'

/**
 * Modul batang Code 128 (true = batang gelap) untuk satu baris, termasuk zona tenang 10 modul.
 * Memakai Code set B (ASCII 32-126). Melempar bila ada karakter di luar itu (mis. huruf beraksen).
 */
export function code128Modules(text: string): boolean[] {
  if (!text) throw new Error('Isi barcode tidak boleh kosong')
  if (!/^[ -~]+$/.test(text)) throw new Error('Barcode Code 128 hanya mendukung karakter ASCII standar')
  const values = [104, ...Array.from(text, (c) => c.charCodeAt(0) - 32)]
  const checksum = values.reduce((sum, v, i) => sum + v * Math.max(i, 1), 0) % 103
  const patterns = [...values, checksum].map((v) => C128[v]).concat(C128_STOP)
  const bars: boolean[] = Array(10).fill(false)
  for (const pat of patterns) {
    let dark = true
    for (const w of pat) {
      for (let k = 0; k < Number(w); k++) bars.push(dark)
      dark = !dark
    }
  }
  return bars.concat(Array(10).fill(false))
}

/** Path SVG batang barcode (satuan modul, tinggi 1) dari run modul gelap yang berurutan. */
export function barPath(bars: boolean[]): string {
  let d = ''
  for (let x = 0; x < bars.length; x++) {
    if (!bars[x]) continue
    let w = 1
    while (bars[x + w]) w++
    d += `M${x} 0h${w}v1h-${w}z`
    x += w - 1
  }
  return d
}
