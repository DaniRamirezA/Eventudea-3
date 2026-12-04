-- EventUdeA: emisión persistente de certificados.
-- Esta migración solo agrega una función para certificados; no modifica perfiles,
-- autenticación, contraseñas, roles, eventos ni inscripciones existentes.

create or replace function public.issue_certificate(p_registration_id uuid)
returns table (
  id uuid,
  registration_id uuid,
  template_id bigint,
  verification_code text,
  issued_at timestamptz,
  template_name text,
  template_description text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations%rowtype;
  v_event public.events%rowtype;
  v_category text;
  v_template public.certificate_templates%rowtype;
  v_certificate public.certificates%rowtype;
  v_template_name text;
begin
  if not public.is_active_app_user() then
    raise exception 'Debes iniciar sesión con una cuenta activa.';
  end if;

  select * into v_registration
  from public.registrations
  where registrations.id = p_registration_id and cancelled = false;

  if not found or v_registration.attendance_status <> 'Asistió' then
    raise exception 'La inscripción no cumple los requisitos de asistencia.';
  end if;

  select * into v_event
  from public.events
  where events.id = v_registration.event_id;

  if not found
     or ((v_event.event_date + v_event.event_time) at time zone 'America/Bogota') > now()
     or v_registration.attendance_percent < v_event.minimum_attendance then
    raise exception 'El participante aún no cumple los requisitos del certificado.';
  end if;

  if v_registration.user_id <> (select auth.uid())
     and not public.is_app_admin()
     and not (
       public.current_app_role() = 'organizador'
       and v_event.organizer_id = (select auth.uid())
     ) then
    raise exception 'No tienes permisos para emitir este certificado.';
  end if;

  select c.name into v_category
  from public.categories c
  where c.id = v_event.category_id;

  v_template_name := case
    when v_category in ('Académico', 'Investigación', 'Tecnología')
      then 'Certificado de participación académica'
    when v_category = 'Cultura'
      then 'Certificado de participación'
    when v_category = 'Bienestar'
      then 'Certificado de asistencia'
    else null
  end;

  if v_template_name is null then
    raise exception 'No existe una plantilla asignada para la categoría de este evento.';
  end if;

  select * into v_template
  from public.certificate_templates
  where name = v_template_name and is_active = true
  order by id
  limit 1;

  if not found then
    raise exception 'La plantilla requerida no está disponible o está inactiva.';
  end if;

  insert into public.certificates (registration_id, template_id, verification_code)
  values (
    p_registration_id,
    v_template.id,
    'CERT-' || upper(substr(replace(extensions.gen_random_uuid()::text, '-', ''), 1, 16))
  )
  on conflict on constraint certificates_registration_id_key do nothing;

  select * into v_certificate
  from public.certificates
  where certificates.registration_id = p_registration_id;

  return query
  select v_certificate.id, v_certificate.registration_id,
         v_certificate.template_id, v_certificate.verification_code,
         v_certificate.issued_at, v_template.name, v_template.description
  from public.certificate_templates v_template
  where v_template.id = v_certificate.template_id;
end;
$$;

revoke all on function public.issue_certificate(uuid) from public, anon;
grant execute on function public.issue_certificate(uuid) to authenticated;
