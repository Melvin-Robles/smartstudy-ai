# SmartStudyAI Backend MVP

API modular en NestJS + TypeScript.

## Alcance

- Registro, inicio de sesión y JWT.
- Biblioteca privada por usuario.
- Carga y validación de PDF, DOCX y TXT.
- Extracción y normalización de texto en segundo plano.
- Estados `UPLOADED`, `PROCESSING`, `READY` y `FAILED`.
- Generación estructurada a través de FastAPI y Ollama local, sin proveedor externo.
- Sesiones básicas de práctica y registro de intentos.
- Autorización por propietario en cada operación de documentos y sesiones.

## Configuración local

Requiere Node.js compatible con el monorepo. Usar una versión LTS compatible con Angular 22 y NestJS. El servicio Python se configura según su [README](../agent-smartstudy/README.md).

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
npm run prisma:generate
npm run prisma:push
npm run start:dev
```

La API queda disponible en `http://localhost:3000/api/v1`.

### Integración local con FastAPI

- `AGENT_BASE_URL=http://127.0.0.1:8000` (solo loopback HTTP explícito).
- `AGENT_SERVICE_TOKEN`: el mismo secreto privado que FastAPI; generar al menos 32 caracteres ASCII sin espacios. Nunca enviar al navegador.
- `AGENT_TIMEOUT_SECONDS=210`: debe superar el tiempo total de inferencia de Python. Ajustar después del benchmark.
- `ADAPTIVE_SKILL_VERSION=1.0.0`: versión compatible aprobada.
- No se necesita ninguna clave Gemini y no se realiza fallback a la nube. Si falta el agente o modelo, se devuelve 503 sin persistir.

### Migración aditiva SQLite

Para una DB existente, **no sobrescribirla**: detener NestJS y cualquier proceso que la use; confirmar la ruta real de `DATABASE_URL` (por defecto `file:./dev.db`, relativa a `prisma/schema.prisma`). Respaldar la DB y archivos asociados de SQLite si existen (`-wal`, `-shm`), y probar primero sobre una copia. Por ejemplo con la ruta por defecto: `Copy-Item prisma/dev.db prisma/dev.hito4.backup.db`. No agregar esos archivos a Git. Ejecutar `npm run prisma:generate` y `npm run prisma:push` sin aceptar pérdida de datos. Si Prisma advierte pérdida o reinicio, detenerse y revisar. Los campos nuevos son opcionales para preservar registros existentes. La prueba de migración utiliza una base temporal con usuario, documento, artefacto, sesión e intento.

Los usuarios nuevos deben enviar `ageYears` entero (1–120); los existentes con perfil null pueden completarlo una sola vez mediante PATCH. El backend no almacena la edad exacta. Angular incorpora estos formularios en Hito 6; la validación en navegador real continúa pendiente.

## Endpoints MVP

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/auth/register` | Registrar usuario |
| POST | `/auth/session` | Iniciar sesión |
| GET | `/auth/me` | Consultar usuario autenticado y perfil vigente |
| PATCH | `/auth/profile` | Completar perfil pendiente una sola vez |
| GET | `/documents` | Listar documentos propios |
| POST | `/documents` | Subir archivo como multipart `file` |
| GET | `/documents/:id` | Consultar estado |
| DELETE | `/documents/:id` | Eliminar documento y derivados |
| POST | `/documents/:id/retry` | Reintentar procesamiento |
| POST | `/documents/:id/artifacts/summary` | Generar resumen |
| POST | `/documents/:id/artifacts/flashcards` | Generar flashcards |
| GET | `/documents/:id/artifacts` | Listar artefactos |
| POST | `/study-sessions` | Crear sesión de flashcards compatibles; artifactId opcional |
| POST | `/study-sessions/:id/attempts` | Registrar intento |
| GET | `/study-sessions/:id` | Consultar sesión |

## Nota de persistencia

El MVP local usa SQLite para arrancar sin infraestructura adicional. La capa de acceso está aislada en Prisma para migrar a PostgreSQL/pgvector en el Step 01/13 sin cambiar los contratos HTTP. El procesamiento en segundo plano local usa `setImmediate`; Redis/BullMQ debe conectarse antes de producción para persistencia de trabajos, reintentos y observabilidad distribuida.
