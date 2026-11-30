# User Stories — MVP

## EPIC-01 Identity

### US-001 — Registro e inicio de sesión

Como estudiante, quiero crear una cuenta e iniciar sesión para acceder de forma privada a mi biblioteca.

**Prioridad:** P0. **Dependencias:** decisión de identidad y backend.

**Aceptación:** Given una cuenta válida, When inicia sesión, Then obtiene una sesión válida; credenciales inválidas no revelan si el usuario existe.

## EPIC-02 Documents

### US-002 — Cargar documento

Como estudiante, quiero cargar un PDF, DOCX o TXT para convertirlo en material de estudio.

**Prioridad:** P0. **Dependencias:** almacenamiento, validación y autorización.

**Aceptación:** Given un archivo permitido dentro del límite, When lo cargo, Then aparece en mi biblioteca con estado `UPLOADED` o `PROCESSING`; un archivo inválido se rechaza con una razón accionable.

### US-003 — Consultar procesamiento

Como estudiante, quiero conocer el estado del procesamiento para saber cuándo puedo estudiar.

**Prioridad:** P0.

**Aceptación:** Given un documento, When consulto su estado, Then veo estado, fecha y error categorizado si falla, sin ver información de otro usuario.

### US-004 — Eliminar documento

Como estudiante, quiero eliminar un documento para controlar mis datos.

**Prioridad:** P0.

**Aceptación:** Given un documento propio, When lo elimino, Then desaparecen el archivo y sus artefactos según la política; un documento ajeno responde como no accesible.

## EPIC-03 AI Study Materials

### US-005 — Generar resumen fundamentado

Como estudiante, quiero un resumen de mi documento para comprender sus ideas principales.

**Prioridad:** P0. **Dependencias:** procesamiento listo, proveedor intercambiable y esquema.

**Aceptación:** Given un documento procesado, When solicito un resumen, Then recibo una estructura válida con referencias; si la evidencia es insuficiente, se informa la limitación.

### US-006 — Generar y practicar flashcards

Como estudiante, quiero obtener flashcards y practicar con ellas para reforzar la retención.

**Prioridad:** P0. **Dependencias:** US-005 y persistencia de artefactos.

**Aceptación:** Given flashcards válidas, When respondo una tarjeta, Then se registra el resultado y se actualiza el progreso básico.

### US-007 — Elegir el modo de práctica

Como estudiante, quiero elegir entre "Repasa lo importante" y "Repaso intensivo" para adaptar el repaso a mi momento de estudio.

**Prioridad:** P0. **Dependencias:** US-006.

**Aceptación:**
- Given flashcards generadas, When entro desde "Continuar práctica", "Practicar flashcards" o el menú lateral, Then veo la selección de documento, versión y modo; no se elige material en silencio.
- Given "Repaso intensivo", When elijo una tarjeta, Then gira mostrando la respuesta y vuelve a la pregunta a los 10 s o con otro clic; si elijo otra, la anterior vuelve (solo una girada); todas tienen el mismo tamaño y el texto cabe sin scroll.
- Given "Repaso intensivo", When he girado todas las tarjetas, Then el progreso es 100 %.
- Given "Repasa lo importante", When pulso "Lo sé" repetidamente, Then el progreso y las conocidas no superan el total y no se registran intentos extra.

### US-008 — Sesión expirada

Como estudiante, quiero volver a iniciar sesión automáticamente cuando mi sesión expire para no quedar bloqueado.

**Prioridad:** P0. **Aceptación:** Given un token vencido, When una solicitud responde 401, Then se limpia la sesión y se redirige a `/login`; un 401 por credenciales inválidas en el login no redirige.

### US-009 — Buscar documentos por nombre

Como estudiante, quiero buscar en mi biblioteca por nombre para encontrar un documento rápido.

**Prioridad:** P1. **Aceptación:** Given varios documentos, When escribo parte del nombre en cualquier combinación de mayúsculas, Then solo se listan los que coinciden; sin coincidencias se muestra "Sin resultados".
