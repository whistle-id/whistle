import { createRequire } from 'node:module'
import { beforeAll, describe, expect, it } from 'vitest'
import bwipjs from 'bwip-js'
import { PNG } from 'pngjs'
import { barPath, code128Modules, qrModules, qrPath, qrPayload } from '../src/utils/qr'
import { decodeLuminance, rgbaToLuminance } from '../src/utils/scanner'
import { patchUpcEReader } from '../src/utils/upcePatch'

const UPCEReaderCjs = createRequire(import.meta.url)('@zxing/library/cjs/core/oned/UPCEReader').default
beforeAll(() => patchUpcEReader(UPCEReaderCjs))

/** Render matriks QR ke peta kecerahan, seperti yang dilihat kamera/gambar. */
function render(modules: boolean[][], scale = 6, invert = false) {
  const w = modules.length * scale
  const lum = new Uint8ClampedArray(w * w)
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const dark = modules[Math.floor(y / scale)][Math.floor(x / scale)]
      lum[y * w + x] = dark !== invert ? 0 : 255
    }
  }
  return { lum, w }
}

describe('label QR: dibuat lalu dibaca kembali oleh scanner aplikasi', () => {
  it.each(['SKU-0001', '00123-A/B', 'KOPI SASET 20g', 'A'.repeat(60)])('SKU "%s" terbaca persis', (sku) => {
    const { lum, w } = render(qrModules(qrPayload({ sku })))
    expect(decodeLuminance(lum, w, w)).toEqual({ text: sku, format: 'QR_CODE' })
  })

  it('qrPayload memangkas spasi tepi; isi kosong ditolak', () => {
    expect(qrPayload({ sku: '  SKU-1 ' })).toBe('SKU-1')
    expect(() => qrModules('')).toThrow()
  })

  it('matriks persegi dengan zona tenang 4 modul dan path SVG tidak kosong', () => {
    const m = qrModules('SKU-1')
    expect(m.every((r) => r.length === m.length)).toBe(true)
    expect(m[0].every((v) => !v) && m[3].every((v) => !v)).toBe(true) // 4 baris pertama terang
    expect(qrPath(m)).toMatch(/^M\d+ \d+h1v1h-1z/)
  })
})

describe('scan dari file gambar', () => {
  it('foto QR (PNG) dari generator independen terbaca lewat rgbaToLuminance + decodeLuminance', async () => {
    const png = PNG.sync.read(await bwipjs.toBuffer({ bcid: 'qrcode', text: 'SKU-77', scale: 4, paddingwidth: 10, paddingheight: 10, backgroundcolor: 'FFFFFF' }))
    const lum = rgbaToLuminance(png.data, png.width, png.height)
    expect(decodeLuminance(lum, png.width, png.height)).toEqual({ text: 'SKU-77', format: 'QR_CODE' })
  })

  it('barcode EAN-13 pada gambar terbaca', async () => {
    const png = PNG.sync.read(await bwipjs.toBuffer({ bcid: 'ean13', text: '4006381333931', scale: 3, height: 15, paddingwidth: 12, paddingheight: 12, backgroundcolor: 'FFFFFF' }))
    expect(decodeLuminance(rgbaToLuminance(png.data, png.width, png.height), png.width, png.height)).toEqual({ text: '4006381333931', format: 'EAN_13' })
  })

  it('QR terang di latar gelap (warna terbalik) tetap terbaca', () => {
    const { lum, w } = render(qrModules('SKU-INV'), 6, true)
    expect(decodeLuminance(lum, w, w)).toEqual({ text: 'SKU-INV', format: 'QR_CODE' })
  })

  it('gambar tanpa kode melempar galat', () => {
    const lum = new Uint8ClampedArray(200 * 200).fill(255)
    expect(() => decodeLuminance(lum, 200, 200)).toThrow()
  })

  it('rgbaToLuminance: hitam=0, putih=255, hijau murni lebih terang dari biru murni', () => {
    const l = rgbaToLuminance([0, 0, 0, 255, 255, 255, 255, 255, 0, 255, 0, 255, 0, 0, 255, 255], 4, 1)
    expect([l[0], l[1]]).toEqual([0, 255])
    expect(l[2]).toBeGreaterThan(l[3])
  })
})

describe('barcode Code 128 dari nomor SKU', () => {
  function renderBars(bars: boolean[], scale = 3, height = 60) {
    const w = bars.length * scale
    const lum = new Uint8ClampedArray(w * height)
    for (let y = 0; y < height; y++) for (let x = 0; x < w; x++) lum[y * w + x] = bars[Math.floor(x / scale)] ? 0 : 255
    return { lum, w, height }
  }

  it.each(['SKU-0001', '00123-A/B', 'abc 123', '8991234567890', '~', 'A'.repeat(40)])('SKU "%s" terbaca kembali sebagai CODE_128', (sku) => {
    const { lum, w, height } = renderBars(code128Modules(sku))
    expect(decodeLuminance(lum, w, height)).toEqual({ text: sku, format: 'CODE_128' })
  })

  it('karakter di luar ASCII dan isi kosong ditolak', () => {
    expect(() => code128Modules('KOPI-é')).toThrow()
    expect(() => code128Modules('')).toThrow()
  })

  it('barPath menggabungkan modul gelap yang berurutan', () => {
    expect(barPath([true, true, false, true])).toBe('M0 0h2v1h-2zM3 0h1v1h-1z')
  })
})
