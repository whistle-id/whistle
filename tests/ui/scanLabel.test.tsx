// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderUI } from './helpers'

vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ role: 'VIEWER' }) }))
const svc = vi.hoisted(() => ({ listProducts: vi.fn(), listCategories: vi.fn() }))
vi.mock('../../src/services/products', async (orig) => ({ ...(await orig<typeof import('../../src/services/products')>()), ...svc }))
const img = vi.hoisted(() => ({ decodeImageFile: vi.fn() }))
vi.mock('../../src/utils/scanImage', () => img)

import MasterBarang from '../../src/pages/MasterBarang'

const prod = (over: Record<string, unknown> = {}) => ({
  id: 'p1', sku: 'SKU-001', barcode: '8991234', product_name: 'Air Mineral', category: null, brand: null, unit: 'PCS',
  location: 'A-01', minimum_stock: '1', is_active: true, ...over,
})

beforeEach(() => {
  svc.listProducts.mockReset().mockResolvedValue({ rows: [prod(), prod({ id: 'p2', sku: 'SKU-002', barcode: null, product_name: 'Teh' })], total: 2 })
  svc.listCategories.mockReset().mockResolvedValue([])
  img.decodeImageFile.mockReset()
})

describe('Master Barang: label QR', () => {
  it('Label QR per barang menampilkan QR berisi SKU (semua peran, termasuk VIEWER)', async () => {
    renderUI(<MasterBarang />)
    const user = userEvent.setup()
    await screen.findByText('SKU-002')
    await user.click(screen.getAllByRole('button', { name: 'Label QR' })[1])
    const dlg = await screen.findByRole('dialog', { name: 'Cetak label QR' })
    expect(within(dlg).getAllByTestId('label')).toHaveLength(1)
    expect(within(dlg).getByRole('img', { name: 'QR SKU-002' })).toBeTruthy()
    expect(within(dlg).getByText('Teh')).toBeTruthy()
  })

  it('Cetak Label Halaman Ini membuat label semua barang; salinan dikalikan; Cetak memanggil window.print', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderUI(<MasterBarang />)
    const user = userEvent.setup()
    await screen.findByText('SKU-002')
    await user.click(screen.getByRole('button', { name: 'Cetak Label Halaman Ini' }))
    const dlg = await screen.findByRole('dialog', { name: 'Cetak label QR' })
    expect(within(dlg).getAllByTestId('label')).toHaveLength(2)
    fireEvent.change(within(dlg).getByLabelText(/Jumlah salinan/), { target: { value: '3' } })
    expect(within(dlg).getAllByTestId('label')).toHaveLength(6)
    // salinan khusus cetak dirender di luar #root
    expect(document.body.querySelectorAll('.print-only [data-testid="label"]')).toHaveLength(6)
    await user.click(within(dlg).getByRole('button', { name: 'Cetak' }))
    expect(print).toHaveBeenCalledTimes(1)
    await user.click(within(dlg).getByRole('button', { name: 'Tutup' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.querySelector('.print-only')).toBeNull()
  })
})

describe('Master Barang: scan', () => {
  it('Scan dari Foto: hasil QR (JSON) menjadi kata kunci pencarian dan modal tertutup', async () => {
    img.decodeImageFile.mockResolvedValue({ text: '{"sku":"SKU-002"}', format: 'QR_CODE' })
    renderUI(<MasterBarang />)
    const user = userEvent.setup()
    await screen.findByText('SKU-002')
    await user.click(screen.getByRole('button', { name: 'Scan Barcode / QR' }))
    const dlg = await screen.findByRole('dialog', { name: 'Scan untuk mencari barang' })
    const file = new File(['x'], 'qr.png', { type: 'image/png' })
    await user.upload(within(dlg).getByLabelText('Pilih gambar barcode atau QR'), file)
    await waitFor(() => expect((screen.getByLabelText('Cari barang') as HTMLInputElement).value).toBe('SKU-002'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(svc.listProducts).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'SKU-002' })), { timeout: 3000 })
  })

  it('gambar tak terbaca: pesan galat tampil dan modal tetap terbuka', async () => {
    img.decodeImageFile.mockRejectedValue(new Error('Tidak ada barcode atau QR yang terbaca pada gambar ini.'))
    renderUI(<MasterBarang />)
    const user = userEvent.setup()
    await screen.findByText('SKU-002')
    await user.click(screen.getByRole('button', { name: 'Scan Barcode / QR' }))
    const dlg = await screen.findByRole('dialog', { name: 'Scan untuk mencari barang' })
    await user.upload(within(dlg).getByLabelText('Pilih gambar barcode atau QR'), new File(['x'], 'a.png', { type: 'image/png' }))
    expect((await within(dlg).findByRole('alert')).textContent).toMatch(/Tidak ada barcode/)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
