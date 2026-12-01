-- Break the circular RLS dependency between events and registrations.
-- The helper only answers whether any registration history exists for an event.
create or replace function public.event_has_registrations(p_event_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.registrations r
    where r.event_id = p_event_id
  );
$$;

revoke all on function public.event_has_registrations(bigint) from public;
grant execute on function public.event_has_registrations(bigint) to authenticated;

drop policy if exists "events_organizer_delete_without_registrations" on public.events;
create policy "events_organizer_delete_without_registrations" on public.events
for delete to authenticated
using (
  public.current_app_role() = 'organizador'
  and organizer_id = (select auth.uid())
  and not public.event_has_registrations(id)
);
