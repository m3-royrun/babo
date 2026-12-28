-- プロフィール画像（1人1枚・上書き。端末で丸く切り抜いて小さくした画像だけを、文字の形で入れる）
-- 表は直接さわらせず、下の関数だけを通す。v … 中身の印（変わった時だけ取り直すため）
create table public.profile_images (
  user_id uuid primary key references auth.users (id) on delete cascade,
  img text not null check (char_length(img) <= 40000 and img ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'),
  v text not null, updated_at timestamptz not null default now()
);
alter table public.profile_images enable row level security;
revoke all on public.profile_images from public, anon, authenticated;
grant select, insert, update, delete on public.profile_images to service_role;

-- 自分の画像を変える（null … 消す）。新しい印を返す
create function public.profile_image_set(p_img text) returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_img is null then
    delete from public.profile_images where user_id = auth.uid();
    return '';
  end if;
  if char_length(p_img) > 40000 or p_img !~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'bad data'; end if;
  k := left(md5(p_img), 12);
  insert into public.profile_images (user_id, img, v) values (auth.uid(), p_img, k)
  on conflict (user_id) do update set img = excluded.img, v = excluded.v, updated_at = now();
  return k;
end $$;

-- 画像を取る。p_have … { ユーザーのid: 端末が持っている印（なければ ''） }。ちがう人の分だけ返す（消した人は v が ''）
create function public.profile_image_get(p_have jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_have is null or jsonb_typeof(p_have) <> 'object' or octet_length(p_have::text) > 40000 then raise exception 'bad data'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.key, 'v', coalesce(i.v, ''), 'img', i.img))
    from jsonb_each_text(p_have) h left join public.profile_images i on i.user_id::text = h.key
    where coalesce(i.v, '') is distinct from h.value), '[]'::jsonb);
end $$;
revoke all on function public.profile_image_set(text), public.profile_image_get(jsonb) from public, anon, service_role;
grant execute on function public.profile_image_set(text), public.profile_image_get(jsonb) to authenticated;
