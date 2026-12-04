# EventUdeA

Plataforma web para publicar, organizar y gestionar eventos de la comunidad de la Universidad de Antioquia. Permite a los asistentes explorar actividades e inscribirse; a los organizadores administrar eventos y verificar asistencia; y a los administradores gestionar aprobaciones, usuarios y catálogos.

**Aplicación desplegada:** https://eventudea-3.vercel.app/  
**Código fuente:** https://github.com/DaniRamirezA/Eventudea-3

## Funcionalidades

### Asistente
- Registro e inicio de sesión con Supabase Auth.
- Exploración y filtrado de eventos publicados.
- Inscripción y cancelación, con control de cupos y prevención de inscripciones activas duplicadas.
- Visualización del código QR individual y consulta del historial.
- Descarga de certificado PDF cuando el evento terminó y se cumple el porcentaje mínimo de asistencia.

### Organizador
- Creación y edición de borradores y envío de eventos a aprobación.
- Consulta de estado y observaciones de revisión.
- Gestión de eventos propios e inscritos.
- Registro de asistencia mediante cámara, imagen o ingreso manual del código QR.
- Consulta y exportación de reportes.

### Administrador
- Aprobación o rechazo de eventos con observaciones.
- Gestión de usuarios, roles y estado de las cuentas.
- Administración de categorías, sedes, espacios y plantillas de certificados.
- Consulta de eventos, inscripciones, certificados y reportes.

## Tecnologías

- **Frontend:** React 19, TypeScript y Next.js 15 (App Router).
- **Estilos e interfaz:** Tailwind CSS 4, componentes reutilizables y Lucide React.
- **Formularios:** React Hook Form y Zod.
- **Backend como servicio:** Supabase Auth, PostgreSQL y API REST de Supabase.
- **Autorización de datos:** Row Level Security (RLS) y funciones PostgreSQL (RPC).
- **QR:** qrcode.react para generar códigos y jsQR para leerlos.
- **Documentos:** jsPDF para certificados PDF y exportación de reportes CSV/XLSX desde el cliente.
- **Despliegue:** Vercel.

## Arquitectura del proyecto

La aplicación separa la interfaz, el estado de la sesión, las reglas de negocio y la persistencia:

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Rutas | `src/app` | Entrada y enrutamiento de Next.js App Router. |
| Vistas | `src/views` | Pantallas por funcionalidad: autenticación, eventos, actividad y administración. |
| Componentes | `src/components` | Elementos reutilizables, navegación visual y lector QR. |
| Estado de aplicación | `src/contexts` | Sesión, datos cargados, operaciones y notificaciones. |
| Navegación | `src/hooks` | Navegación entre pantallas e historial del navegador. |
| Servicios | `src/services` | Reglas de eventos, autenticación heredada y generación de documentos. |
| Repositorios | `src/repositories` | Acceso a datos mediante el repositorio Supabase y adaptador local auxiliar. |
| Integración | `src/lib` | Cliente REST/Auth y utilidades de Supabase. |
| Tipos y validaciones | `src/types`, `src/validations` | Contratos TypeScript y esquemas Zod. |
| Base de datos | `supabase/migrations` | Tablas, políticas RLS, funciones RPC y cambios del esquema. |
| Pruebas | `tests` | Pruebas automatizadas de reglas de negocio. |

### Flujo de datos

1. Las vistas reciben el estado y las operaciones desde `AppContext`.
2. `AppContext` inicializa la sesión con Supabase Auth y solicita los datos al `SupabaseRepository`.
3. El repositorio consulta la API REST de Supabase y transforma las filas de PostgreSQL a los tipos de dominio de la aplicación.
4. Las operaciones sensibles —por ejemplo, inscribirse, cancelar, registrar asistencia o aprobar eventos— se ejecutan mediante funciones RPC en PostgreSQL.
5. Las políticas RLS limitan las filas y operaciones accesibles según el usuario y su rol.

## Estructura principal

```text
src/
├── app/                 # Rutas Next.js
├── components/          # Componentes reutilizables y lector QR
├── contexts/            # Estado global y sesión
├── hooks/               # Navegación
├── lib/                 # Cliente Supabase y utilidades
├── repositories/         # Persistencia
├── services/             # Reglas de negocio y documentos
├── types/                # Tipos de dominio
├── validations/          # Esquemas Zod
└── views/                # Pantallas de la aplicación
supabase/
├── migrations/           # Esquema, RLS y funciones SQL
└── bootstrap-admin.sql   # Promoción inicial de una cuenta a administrador
tests/                    # Pruebas automatizadas
```

## Configuración local

### Requisitos
- Node.js compatible con Next.js 15.
- pnpm.
- Un proyecto de Supabase con las migraciones aplicadas.

### Instalación

```bash
pnpm install
```

### Variables de entorno

Crear un archivo `.env.local` en la raíz:

```env
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TU_PUBLISHABLE_O_ANON_KEY
```

En Vercel, configurar las mismas variables en los entornos correspondientes y volver a desplegar después de modificarlas.

**Seguridad:** la clave publicable/anon está diseñada para uso desde el cliente y debe estar acompañada de políticas RLS correctas. Nunca incluir una clave `service_role` o `sb_secret` en variables `NEXT_PUBLIC_*`, en el repositorio ni en el navegador.

### Base de datos

Las migraciones se encuentran en `supabase/migrations/`. Aplicarlas al proyecto Supabase en orden cronológico. La configuración de conexión y los pasos para crear el primer administrador están documentados en [supabase/README.md](supabase/README.md).

### Ejecutar y verificar

```bash
pnpm dev
```

Abrir http://localhost:3000.

Comandos adicionales:

```bash
pnpm test       # Pruebas automatizadas
pnpm build      # Compilación de Next.js
pnpm verify     # Pruebas, TypeScript y compilaciones configuradas
pnpm dev:preview
pnpm build:preview
```

## Reglas funcionales relevantes

- Solo los asistentes pueden inscribirse en eventos publicados y con cupos disponibles.
- Una persona no puede mantener dos inscripciones activas para el mismo evento.
- Los organizadores gestionan sus propios eventos; la publicación requiere aprobación administrativa.
- La asistencia se registra una sola vez por inscripción y debe corresponder a un evento administrado por el organizador autenticado.
- El certificado requiere que el evento haya terminado, que la inscripción no esté cancelada y que la asistencia registrada alcance el porcentaje mínimo configurado.
- La emisión del certificado queda registrada en la base de datos; el archivo PDF se genera para descarga en el navegador.

## Seguridad y consideraciones

- Supabase Auth gestiona las credenciales y las sesiones.
- Los roles de aplicación se almacenan en `profiles`; las políticas RLS y funciones RPC aplican controles en la base de datos.
- La clave publicable de Supabase no reemplaza las políticas RLS. La seguridad depende de mantener las migraciones y permisos correctamente aplicados.
- La lectura de cámara requiere permiso del usuario y un contexto seguro (HTTPS o localhost). También se puede leer desde una imagen o introducir el código manualmente.
- El restablecimiento de contraseña y la confirmación de registro dependen de la configuración de correo y de las URL de redirección del proyecto Supabase.
- Los certificados PDF generados son documentos digitales de la aplicación. No incluyen firma digital institucional ni constituyen, por sí solos, una validación oficial de la Universidad.

## Documentación relacionada

- [Guía de configuración de Supabase](supabase/README.md)
- [Migraciones SQL](supabase/migrations/)
- [Aplicación desplegada](https://eventudea-3.vercel.app/)
