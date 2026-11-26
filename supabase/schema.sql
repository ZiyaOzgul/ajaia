-- Ajaia Docs Collaborative Editor Schema & RLS Policies for Supabase (Postgres)
-- Clean production schema (starts empty; users and documents are created on demand).

create schema if not exists private;

create table if not exists public.app_users (
  id text primary key,
  name text not null,
  email text not null unique,
  initials text not null,
  avatar_color text not null default '#4f46e5',
  created_at timestamptz not null default now()
);

create table if not exists public.documents (
  id text primary key,
  title text not null,
  content text not null default '<p></p>',
  owner_id text not null references public.app_users(id) on delete cascade,
  last_edited_by_id text not null references public.app_users(id),
  source_file_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.document_shares (
  document_id text not null references public.documents(id) on delete cascade,
  user_id text not null references public.app_users(id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

create index if not exists idx_documents_owner_id on public.documents (owner_id);
create index if not exists idx_documents_last_edited_by_id on public.documents (last_edited_by_id);
create index if not exists idx_documents_updated_at on public.documents (updated_at desc);
create index if not exists idx_document_shares_user_id on public.document_shares (user_id);

create or replace function private.current_app_user_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(trim((current_setting('request.headers', true)::json ->> 'x-ajaia-user-id')), '');
$$;

create or replace function private.is_document_owner(p_doc_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.documents d
    where d.id = p_doc_id
      and d.owner_id = private.current_app_user_id()
  );
$$;

create or replace function private.is_shared_viewer(p_doc_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.document_shares ds
    where ds.document_id = p_doc_id
      and ds.user_id = private.current_app_user_id()
  );
$$;

create or replace function private.is_shared_editor(p_doc_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.document_shares ds
    where ds.document_id = p_doc_id
      and ds.user_id = private.current_app_user_id()
      and ds.role = 'editor'
  );
$$;

create or replace function public.get_document_access_summary(p_doc_id text)
returns table (
  id text,
  title text,
  owner_id text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.title, d.owner_id, d.created_at, d.updated_at
  from public.documents d
  where d.id = p_doc_id
    and private.current_app_user_id() is not null
  limit 1;
$$;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.app_users to anon, authenticated;
grant select, insert, update, delete on table public.documents to anon, authenticated;
grant select, insert, update, delete on table public.document_shares to anon, authenticated;
grant all privileges on table public.app_users, public.documents, public.document_shares to service_role;

grant usage on schema private to anon, authenticated, service_role;
revoke all on all functions in schema private from public;
grant execute on function private.current_app_user_id() to anon, authenticated, service_role;
grant execute on function private.is_document_owner(text) to anon, authenticated, service_role;
grant execute on function private.is_shared_viewer(text) to anon, authenticated, service_role;
grant execute on function private.is_shared_editor(text) to anon, authenticated, service_role;

revoke execute on function public.get_document_access_summary(text) from public;
grant execute on function public.get_document_access_summary(text) to anon, authenticated, service_role;

alter table public.app_users enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

create policy app_users_select on public.app_users
  for select to anon, authenticated
  using ((select private.current_app_user_id()) is not null);

create policy app_users_insert on public.app_users
  for insert to anon, authenticated
  with check (
    (select private.current_app_user_id()) is not null
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

create policy app_users_update on public.app_users
  for update to anon, authenticated
  using (id = (select private.current_app_user_id()))
  with check (id = (select private.current_app_user_id()));

create policy app_users_delete on public.app_users
  for delete to anon, authenticated
  using (id = (select private.current_app_user_id()));

create policy documents_select on public.documents
  for select to anon, authenticated
  using (
    owner_id = (select private.current_app_user_id())
    or (select private.is_shared_viewer(id))
  );

create policy documents_insert on public.documents
  for insert to anon, authenticated
  with check (
    owner_id = (select private.current_app_user_id())
    and last_edited_by_id = (select private.current_app_user_id())
  );

create policy documents_update on public.documents
  for update to anon, authenticated
  using (
    owner_id = (select private.current_app_user_id())
    or (select private.is_shared_editor(id))
  )
  with check (
    owner_id = (select private.current_app_user_id())
    or (select private.is_shared_editor(id))
  );

create policy documents_delete on public.documents
  for delete to anon, authenticated
  using (owner_id = (select private.current_app_user_id()));

create policy document_shares_select on public.document_shares
  for select to anon, authenticated
  using (
    user_id = (select private.current_app_user_id())
    or (select private.is_document_owner(document_id))
    or (select private.is_shared_viewer(document_id))
  );

create policy document_shares_insert on public.document_shares
  for insert to anon, authenticated
  with check (
    (select private.is_document_owner(document_id))
    and user_id <> (select private.current_app_user_id())
  );

create policy document_shares_update on public.document_shares
  for update to anon, authenticated
  using ((select private.is_document_owner(document_id)))
  with check (
    (select private.is_document_owner(document_id))
    and user_id <> (select private.current_app_user_id())
  );

create policy document_shares_delete on public.document_shares
  for delete to anon, authenticated
  using ((select private.is_document_owner(document_id)));
