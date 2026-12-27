import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library'

/** Format yang didukung (Bagian 13). */
export const SUPPORTED_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.QR_CODE,
]

export function buildScanHints(): Map<DecodeHintType, unknown> {
  const hints = new Map<DecodeHintType, unknown>()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS)
  hints.set(DecodeHintType.TRY_HARDER, true)
  return hints
}

export function formatName(format: BarcodeFormat): string {
  return BarcodeFormat[format] ?? String(format)
}

/** Kamera belakang sebagai default; gagal -> dicoba tanpa batasan arah kamera. */
export function rearCameraConstraints(deviceId?: string): MediaStreamConstraints {
  return {
    audio: false,
    video: deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  }
}

/** Ubah piksel RGBA (mis. ImageData.data) menjadi peta kecerahan 8-bit untuk ZXing. */
export function rgbaToLuminance(data: ArrayLike<number>, width: number, height: number): Uint8ClampedArray {
  const lum = new Uint8ClampedArray(width * height)
  for (let i = 0; i < lum.length; i++) {
    lum[i] = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2])
  }
  return lum
}

/**
 * Decode satu gambar statis memakai konfigurasi yang sama dengan scanner kamera.
 * Bila gagal, dicoba lagi dengan warna dibalik (kode terang di latar gelap). Melempar bila tidak terbaca.
 */
export function decodeLuminance(lum: Uint8ClampedArray, width: number, height: number): { text: string; format: string } {
  const source = new RGBLuminanceSource(lum, width, height)
  const attempt = (s: RGBLuminanceSource | ReturnType<RGBLuminanceSource['invert']>) => {
    const r = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(s)), buildScanHints() as never)
    return { text: r.getText(), format: formatName(r.getBarcodeFormat()) }
  }
  try {
    return attempt(source)
  } catch {
    return attempt(source.invert())
  }
}
