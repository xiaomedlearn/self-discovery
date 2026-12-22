begin;
create table public.medlearn_progress_v1 (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 module text not null check (module in ('yingxiang','kangfu','cases')),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144),
 revision uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default now(),
 primary key (user_id,module)
);
alter table public.medlearn_progress_v1 enable row level security;
revoke all on public.medlearn_progress_v1 from public, anon, authenticated;
grant select, delete, insert(module,payload), update(payload) on public.medlearn_progress_v1 to authenticated;
create policy own_learning on public.medlearn_progress_v1 for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function public.medlearn_stamp_v1() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision:=gen_random_uuid();
 new.updated_at:=now();
 return new;
end;
$$;
revoke all on function public.medlearn_stamp_v1() from public, anon, authenticated;
create trigger stamp before update on public.medlearn_progress_v1 for each row execute function public.medlearn_stamp_v1();
commit;
