import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './harness'

let t: TestDb
let admin: string
let wh: string
let viewer: string
let ids: Record<string, string> = {}

const q = (sql: string, params: unknown[] = []) => t.db.query<Record<string, any>>(sql, params)
const bulk = (who: string | null, list: string[], changes: unknown, role: 'authenticated' | 'anon' = 'authenticated') =>
  t.as(who, () => q(`select public.bulk_update_products($1::uuid[], $2::jsonb) as r`, [list, JSON.stringify(changes)]), role)
const prod = async (sku: string) => (await q(`select * from public.products where sku = $1`, [sku])).rows[0]

beforeAll(async () => {
  t = await createTestDb()
  admin = await t.createUser('admin@whistle.test', 'ADMIN')
  wh = await t.createUser('gudang@whistle.test', 'WAREHOUSE')
  viewer = await t.createUser('viewer@whistle.test', 'VIEWER')
}, 60_000)

afterAll(async () => {
  await t.db.close()
})

beforeEach(async () => {
  await q(`delete from public.products`)
  const r = await q(
    `insert into public.products (sku, barcode, product_name, category, brand, unit, location) values
       ('A-1', null, 'Barang A', 'Lama', 'MerekX', 'PCS', 'R1'),
       ('A-2', '8990001', 'Barang B', 'Lama', null, 'PCS', null),
       ('A-3', null, 'Barang C', null, null, 'BOX', null),
       ('00123', null, 'Barang D', null, null, 'PCS', null)
     returning sku, id`,
  )
  ids = Object.fromEntries(r.rows.map((x) => [x.sku, x.id]))
})

describe('bulk_update_products: hak akses dan validasi', () => {
  it('hanya ADMIN', async () => {
    for (const who of [wh, viewer]) await expect(bulk(who, [ids['A-1']], { category: 'Baru' })).rejects.toThrow(/Hanya ADMIN/)
    await expect(bulk(null, [ids['A-1']], { category: 'Baru' }, 'anon')).rejects.toThrow(/permission denied/)
    expect((await prod('A-1')).category).toBe('Lama')
  })

  it('daftar kosong, perubahan kosong, kolom terlarang, satuan kosong ditolak', async () => {
    await expect(bulk(admin, [], { category: 'X' })).rejects.toThrow(/minimal satu/)
    await expect(bulk(admin, [ids['A-1']], {})).rejects.toThrow(/Tidak ada perubahan/)
    for (const col of ['sku', 'product_name', 'minimum_stock', 'id']) {
      await expect(bulk(admin, [ids['A-1']], { [col]: 'X' })).rejects.toThrow(/tidak dapat diubah secara massal/)
    }
    await expect(bulk(admin, [ids['A-1']], { unit: '  ' })).rejects.toThrow(/Satuan/)
    await expect(bulk(admin, [ids['A-1']], { is_active: 'ya' })).rejects.toThrow(/true atau false/)
  })

  it('id yang tidak ada membatalkan semuanya', async () => {
    await expect(bulk(admin, [ids['A-1'], '00000000-0000-0000-0000-000000000000'], { category: 'Baru' })).rejects.toThrow(/tidak ditemukan/)
    expect((await prod('A-1')).category).toBe('Lama')
  })
})

describe('bulk_update_products: perubahan', () => {
  it('mengubah kategori/merek/lokasi/satuan hanya untuk barang terpilih; kosong = dikosongkan; kolom lain utuh', async () => {
    const res = await bulk(admin, [ids['A-1'], ids['A-2']], { category: ' Minuman ', brand: '', location: 'R9', unit: 'DUS' })
    expect(res.rows[0].r).toMatchObject({ rows: 2, barcode_filled: 0 })
    expect(await prod('A-1')).toMatchObject({ category: 'Minuman', brand: null, location: 'R9', unit: 'DUS', product_name: 'Barang A', sku: 'A-1' })
    expect(await prod('A-2')).toMatchObject({ category: 'Minuman', barcode: '8990001' })
    expect(await prod('A-3')).toMatchObject({ category: null, unit: 'BOX' })
  })

  it('menonaktifkan dan mengaktifkan massal', async () => {
    await bulk(admin, [ids['A-1'], ids['A-3']], { is_active: false })
    expect((await prod('A-1')).is_active).toBe(false)
    expect((await prod('A-2')).is_active).toBe(true)
    await bulk(admin, [ids['A-1']], { is_active: true })
    expect((await prod('A-1')).is_active).toBe(true)
  })

  it('barcode_from_sku: hanya barang tanpa barcode; yang sudah punya tidak ditimpa; nol di depan terjaga', async () => {
    const res = await bulk(admin, [ids['A-1'], ids['A-2'], ids['00123']], { barcode_from_sku: true })
    expect(res.rows[0].r).toMatchObject({ rows: 3, barcode_filled: 2 })
    expect((await prod('A-1')).barcode).toBe('A-1')
    expect((await prod('A-2')).barcode).toBe('8990001')
    expect((await prod('00123')).barcode).toBe('00123')
  })

  it('barcode bentrok dengan barang lain membatalkan seluruh perubahan', async () => {
    await q(`update public.products set barcode = 'A-1' where sku = 'A-3'`) // barcode "A-1" sudah dipakai A-3
    await expect(bulk(admin, [ids['A-1'], ids['00123']], { category: 'Baru', barcode_from_sku: true })).rejects.toThrow(/sudah dipakai/)
    expect((await prod('A-1')).category).toBe('Lama')
    expect((await prod('00123')).barcode).toBeNull()
  })

  it('tercatat di audit: ringkasan BULK_UPDATE dan perubahan per barang', async () => {
    const before = Number((await q(`select count(*)::int n from public.audit_logs where action = 'UPDATE'`)).rows[0].n)
    await bulk(admin, [ids['A-1'], ids['A-3']], { category: 'Audit' })
    const sum = await q(`select user_id, new_value from public.audit_logs where action = 'BULK_UPDATE' order by created_at desc limit 1`)
    expect(sum.rows[0].user_id).toBe(admin)
    expect(sum.rows[0].new_value).toMatchObject({ rows: 2, changes: { category: 'Audit' } })
    const after = Number((await q(`select count(*)::int n from public.audit_logs where action = 'UPDATE'`)).rows[0].n)
    expect(after - before).toBe(2)
  })

  it('tidak menyentuh saldo stok dan ledger', async () => {
    const a = await q(`select count(*)::int n from public.stock_balances`)
    const b = await q(`select count(*)::int n from public.inventory_movements`)
    await bulk(admin, [ids['A-1']], { unit: 'KG' })
    expect((await q(`select count(*)::int n from public.stock_balances`)).rows[0].n).toBe(a.rows[0].n)
    expect((await q(`select count(*)::int n from public.inventory_movements`)).rows[0].n).toBe(b.rows[0].n)
  })
})
