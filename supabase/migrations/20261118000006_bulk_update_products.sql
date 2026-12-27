-- WHISTLE: edit massal master barang (atomik, hanya ADMIN).
--
-- p_changes (jsonb) hanya boleh berisi kolom master non-kunci:
--   category, brand, location : teks; kosong = dikosongkan
--   unit                      : teks, tidak boleh kosong
--   is_active                 : boolean
--   barcode_from_sku          : true = isi barcode dengan SKU, HANYA untuk barang yang barcode-nya masih kosong
-- SKU, nama, saldo, ledger, dan nilai persediaan tidak pernah tersentuh.
-- Satu barang gagal (mis. barcode bentrok) = seluruh perubahan dibatalkan.
-- Setiap baris yang berubah tercatat otomatis oleh trigger audit products; ringkasan dicatat sebagai BULK_UPDATE.

create function public.bulk_update_products(p_ids uuid[], p_changes jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  k text;
  v_wanted integer;
  v_found integer;
  v_changed integer;
  v_barcode_filled integer := 0;
  v_from_sku boolean;
begin
  if not app.is_admin() then
    raise exception 'Hanya ADMIN yang boleh mengubah barang secara massal' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then
    raise exception 'Pilih minimal satu barang' using errcode = '22023';
  end if;
  if cardinality(p_ids) > 1000 then
    raise exception 'Maksimal 1000 barang per edit massal' using errcode = '22023';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then
    raise exception 'Tidak ada perubahan yang diminta' using errcode = '22023';
  end if;

  for k in select jsonb_object_keys(p_changes) loop
    if k not in ('category', 'brand', 'location', 'unit', 'is_active', 'barcode_from_sku') then
      raise exception 'Kolom "%" tidak dapat diubah secara massal', k using errcode = '22023';
    end if;
  end loop;
  if p_changes ? 'unit' and nullif(btrim(p_changes ->> 'unit'), '') is null then
    raise exception 'Satuan tidak boleh kosong' using errcode = '23514';
  end if;
  if p_changes ? 'is_active' and jsonb_typeof(p_changes -> 'is_active') <> 'boolean' then
    raise exception 'Status aktif harus true atau false' using errcode = '22023';
  end if;
  if p_changes ? 'barcode_from_sku' and jsonb_typeof(p_changes -> 'barcode_from_sku') <> 'boolean' then
    raise exception 'barcode_from_sku harus true atau false' using errcode = '22023';
  end if;
  v_from_sku := coalesce((p_changes ->> 'barcode_from_sku')::boolean, false);

  select count(distinct x) into v_wanted from unnest(p_ids) x;
  select count(*) into v_found from public.products where id = any (p_ids);
  if v_found <> v_wanted then
    raise exception '% barang tidak ditemukan (mungkin sudah dihapus)', v_wanted - v_found using errcode = 'P0002';
  end if;

  if v_from_sku then
    select count(*) into v_barcode_filled from public.products where id = any (p_ids) and barcode is null;
  end if;

  begin
    update public.products p set
      category  = case when p_changes ? 'category' then nullif(btrim(p_changes ->> 'category'), '') else p.category end,
      brand     = case when p_changes ? 'brand'    then nullif(btrim(p_changes ->> 'brand'), '')    else p.brand end,
      location  = case when p_changes ? 'location' then nullif(btrim(p_changes ->> 'location'), '') else p.location end,
      unit      = case when p_changes ? 'unit'     then btrim(p_changes ->> 'unit')                 else p.unit end,
      is_active = case when p_changes ? 'is_active' then (p_changes ->> 'is_active')::boolean       else p.is_active end,
      barcode   = case when v_from_sku and p.barcode is null then p.sku else p.barcode end
    where p.id = any (p_ids);
  exception
    when unique_violation then
      raise exception 'Barcode yang disamakan dengan SKU sudah dipakai barang lain; tidak ada perubahan disimpan'
        using errcode = '23505';
  end;
  get diagnostics v_changed = row_count;

  insert into public.audit_logs (user_id, action, table_name, new_value)
  values (auth.uid(), 'BULK_UPDATE', 'products',
    jsonb_build_object('rows', v_changed, 'changes', p_changes, 'barcode_filled', v_barcode_filled));

  return jsonb_build_object('rows', v_changed, 'barcode_filled', v_barcode_filled);
end;
$$;

revoke all on function public.bulk_update_products(uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.bulk_update_products(uuid[], jsonb) to authenticated;
