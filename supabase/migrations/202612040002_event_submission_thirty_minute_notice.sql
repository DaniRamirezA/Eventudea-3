-- Reduce the event submission notice from two hours to thirty minutes.
-- Drafts remain unrestricted; this applies only when submitting for approval.
create or replace function public.enforce_event_submission_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'Pendiente de aprobación'
     and public.current_app_role() = 'organizador'
     and public.event_starts_at(new.event_date, new.event_time) < now() + interval '30 minutes' then
    raise exception 'Debes enviar el evento con al menos 30 minutos de anticipación. Ajusta la fecha o la hora para continuar.';
  end if;
  return new;
end;
$$;

drop trigger if exists events_submission_notice on public.events;
create trigger events_submission_notice
before insert or update of status, event_date, event_time
on public.events
for each row
execute function public.enforce_event_submission_notice();
