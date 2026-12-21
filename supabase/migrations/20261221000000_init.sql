-- Cases belong to a mediator (a Supabase Auth user).
create table public.cases (
  id uuid primary key default gen_random_uuid(),
  mediator_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'New case' check (char_length(title) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cases_mediator_idx on public.cases(mediator_id);

-- One secret link per side of a case. Parties never sign in; the token is their key.
create table public.party_links (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  side text not null check (side in ('a','b')),
  token text not null unique default replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),
  created_at timestamptz not null default now(),
  unique (case_id, side)
);

-- Every what-if version. owner says whose it is: the mediator, or party a / b.
create table public.versions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  owner text not null check (owner in ('mediator','a','b')),
  name text not null default 'Version' check (char_length(name) <= 60),
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) < 400000),
  shared boolean not null default false,
  source_id uuid references public.versions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index versions_case_idx on public.versions(case_id);
create index versions_source_idx on public.versions(source_id);

create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger cases_touch before update on public.cases for each row execute function public.touch();
create trigger versions_touch before update on public.versions for each row execute function public.touch();

alter table public.cases enable row level security;
alter table public.party_links enable row level security;
alter table public.versions enable row level security;

create policy "mediator owns case" on public.cases for all to authenticated
  using (mediator_id = (select auth.uid())) with check (mediator_id = (select auth.uid()));

create policy "mediator manages links" on public.party_links for all to authenticated
  using (exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())))
  with check (exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())));

-- Mediator sees every version in their cases, but can only change their own.
create policy "mediator reads versions" on public.versions for select to authenticated
  using (exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())));
create policy "mediator inserts own versions" on public.versions for insert to authenticated
  with check (owner = 'mediator' and exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())));
create policy "mediator updates own versions" on public.versions for update to authenticated
  using (owner = 'mediator' and exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())))
  with check (owner = 'mediator');
create policy "mediator deletes own versions" on public.versions for delete to authenticated
  using (owner = 'mediator' and exists (select 1 from public.cases c where c.id = case_id and c.mediator_id = (select auth.uid())));

-- Party access goes only through these functions, keyed by the secret link token.
create or replace function public.party_open(p_token text) returns jsonb
language plpgsql security definer set search_path = '' stable as $$
declare l public.party_links; c public.cases;
begin
  select * into l from public.party_links where token = p_token;
  if not found then raise exception 'link not found' using errcode = 'P0002'; end if;
  select * into c from public.cases where id = l.case_id;
  return jsonb_build_object(
    'side', l.side,
    'case', jsonb_build_object('id', c.id, 'title', c.title),
    'versions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', v.id, 'owner', v.owner, 'name', v.name, 'state', v.state,
        'source_id', v.source_id, 'updated_at', v.updated_at) order by v.updated_at desc)
      from public.versions v
      where v.case_id = c.id and ((v.owner = 'mediator' and v.shared) or v.owner = l.side)), '[]'::jsonb));
end $$;

create or replace function public.party_save(p_token text, p_id uuid, p_name text, p_state jsonb, p_source uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.party_links; r public.versions;
begin
  select * into l from public.party_links where token = p_token;
  if not found then raise exception 'link not found' using errcode = 'P0002'; end if;
  if p_id is null then
    insert into public.versions(case_id, owner, name, state, source_id)
    values (l.case_id, l.side, left(coalesce(p_name,'My version'),60), p_state,
      (select id from public.versions where id = p_source and case_id = l.case_id))
    returning * into r;
  else
    update public.versions set name = left(coalesce(p_name,name),60), state = p_state
    where id = p_id and case_id = l.case_id and owner = l.side returning * into r;
    if not found then raise exception 'not your version' using errcode = '42501'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'updated_at', r.updated_at);
end $$;

create or replace function public.party_delete(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.party_links;
begin
  select * into l from public.party_links where token = p_token;
  if not found then raise exception 'link not found' using errcode = 'P0002'; end if;
  delete from public.versions where id = p_id and case_id = l.case_id and owner = l.side;
end $$;

revoke all on function public.party_open(text), public.party_save(text,uuid,text,jsonb,uuid), public.party_delete(text,uuid) from public;
grant execute on function public.party_open(text), public.party_save(text,uuid,text,jsonb,uuid), public.party_delete(text,uuid) to anon, authenticated;
revoke all on function public.touch() from public, anon, authenticated;
