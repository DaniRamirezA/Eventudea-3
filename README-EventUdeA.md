# EventUdeA · Documentación técnica

## 1. Descripción

EventUdeA es una aplicación web para la gestión del ciclo de vida de eventos universitarios. Centraliza la publicación y consulta de eventos, las inscripciones, la validación de asistencia mediante QR y la generación de certificados y reportes.

La aplicación desplegada está disponible en https://eventudea-3.vercel.app/ y el código fuente en https://github.com/DaniRamirezA/Eventudea-3.

## 2. Funcionalidades por rol

### Asistente
- Registro e inicio de sesión.
- Consulta y filtrado de eventos publicados.
- Inscripción y cancelación con validación de cupos.
- Consulta de inscripciones, historial y código QR.
- Descarga de certificado PDF cuando cumple las condiciones de finalización y asistencia.

### Organizador
- Creación y edición de eventos.
- Guardado de borradores y envío a aprobación.
- Consulta de observaciones y estado de solicitudes.
- Consulta de inscritos y gestión de asistencia mediante QR.
- Reportes y exportación de datos.

### Administrador
- Aprobación y rechazo de eventos.
- Gestión de usuarios, roles y estados.
- Gestión de categorías, sedes, espacios y plantillas.
- Consulta de eventos, inscripciones, certificados y reportes.

## 3. Arquitectura

La solución utiliza una arquitectura por capas dentro de una aplicación Next.js:

| Capa | Archivos | Función |
|---|---|---|
| Presentación | `src/views`, `src/components` | Renderiza pantallas y componentes de interacción. |
| Aplicación / estado | `src/contexts/AppContext.tsx` | Inicializa sesión, carga datos y coordina operaciones. |
| Servicios | `src/services` | Contiene reglas de dominio y generación de documentos. |
| Repositorio | `src/repositories/supabase-repository.ts` | Encapsula consultas y comandos hacia Supabase. |
| Integración | `src/lib/supabase.ts` | Gestiona Auth, sesión y solicitudes REST autenticadas. |
| Dominio y validación | `src/types`, `src/validations` | Define contratos, tipos y validaciones Zod. |
| Persistencia | `supabase/migrations` | Define PostgreSQL, RLS, índices, triggers y funciones RPC. |

### Flujo general

1. El usuario interactúa con una vista.
2. La vista consume el contexto de aplicación.
3. El contexto coordina la operación con el repositorio Supabase.
4. El repositorio consulta tablas o ejecuta funciones RPC.
5. PostgreSQL aplica restricciones y políticas RLS.
6. El contexto actualiza los datos y la interfaz.

## 4. Patrones y decisiones de diseño identificables en el código

- **Repository:** `SupabaseRepository` concentra las operaciones de persistencia y evita que las vistas construyan directamente las consultas REST.
- **Service Layer:** `event-service.ts` reúne reglas de negocio y funciones de consulta derivadas, separadas de la presentación.
- **Context / Provider:** `AppContext.tsx` comparte sesión, datos y operaciones entre componentes sin propagar todas las dependencias manualmente.
- **Componentización:** las vistas se construyen con componentes reutilizables, como encabezados, controles, tarjetas y modales.
- **Validación declarativa:** `forms.ts` define esquemas Zod y `EventEditor.tsx` los integra con React Hook Form.
- **Control de acceso por roles:** la interfaz adapta la navegación al rol y la base de datos refuerza permisos mediante RLS y funciones RPC. La validación visual de rutas no sustituye los controles de servidor/base de datos.

Estos nombres describen decisiones presentes en el código; no implican que se haya implementado un framework formal de patrones adicional.

## 5. Persistencia y seguridad

La persistencia principal de la aplicación está implementada con Supabase: Supabase Auth administra la autenticación y PostgreSQL almacena perfiles, eventos, categorías, sedes, inscripciones, plantillas y certificados.

Las migraciones SQL en `supabase/migrations/` definen:
- Tablas y relaciones mediante claves primarias y foráneas.
- Restricciones e índices para integridad y consultas.
- Row Level Security (RLS) para limitar acceso a registros.
- Funciones RPC para operaciones que requieren validaciones centralizadas, como inscripción, cancelación, asistencia, revisión de eventos, administración de perfiles y emisión de certificados.
- Triggers asociados a la creación y actualización de perfiles y registros.

El repositorio local y los datos semilla permanecen en el código como auxiliares, pero el contexto principal de la aplicación instancia `SupabaseRepository`.

### Variables de entorno

Configurar en `.env.local` y en Vercel:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

No exponer claves secretas ni `service_role` en variables públicas.

## 6. Calidad y pruebas

El proyecto incluye pruebas automatizadas en `tests/business.test.ts`, además de TypeScript y comandos de compilación definidos en `package.json`.

Comandos disponibles:

```bash
pnpm test
pnpm build
pnpm verify
```

Las validaciones funcionales incorporadas en el código incluyen:
- Inscripción solo en eventos publicados, futuros y con cupos.
- Prevención de inscripciones activas duplicadas.
- Restricción de acciones según el rol y la propiedad del evento.
- Validación de datos de formularios con Zod.
- Control de duplicidad al registrar asistencia.
- Requisitos de finalización y porcentaje mínimo para emitir certificados.

La ejecución satisfactoria de una compilación o de pruebas automatizadas no sustituye una prueba integral de todos los flujos en el entorno desplegado. Antes de una entrega, se recomienda ejecutar los recorridos con cuentas de cada rol y revisar las variables, políticas y migraciones del proyecto Supabase conectado.

## 7. Funcionalidades y límites que deben comunicarse con precisión

- El lector QR permite cámara, imagen y entrada manual; la cámara requiere permisos y HTTPS.
- El certificado se registra en Supabase y el PDF se genera en el navegador. El documento no incorpora firma digital institucional ni validación oficial externa.
- El envío de confirmaciones y recuperación de contraseña depende de la configuración de correo y redirecciones en Supabase.
- Los reportes pueden exportarse desde la aplicación; la exportación no equivale a un servicio de analítica externo.
- La seguridad efectiva depende de que las migraciones RLS estén aplicadas en el proyecto Supabase de producción y de que las credenciales de entorno correspondan al proyecto correcto.

## 8. Ejecución local

```bash
pnpm install
pnpm dev
```

Abrir http://localhost:3000. Para compilar y verificar:

```bash
pnpm test
pnpm build
pnpm verify
```

Consultar [README.md](README.md) para la guía de instalación completa y [supabase/README.md](supabase/README.md) para configurar la base de datos y el primer administrador.
