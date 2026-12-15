# Portal G18 · Grupo Dieciocho

Portal administrativo de Grupo Dieciocho para ARIA, KAVA y SIMJATI.

**Versión 2.0 (Supabase)** — módulos disponibles:
- **Caja menuda:** registro día a día, fondo a favor, PDF en gris de una hoja.
- **Aprobación doble:** Gerencia General + Administración. Con las dos firmas el reporte queda cerrado.
- **Aprobaciones:** bandeja de pendientes para Gerencia General y Administración.
- **Usuarios:** alta de usuarios con contraseña temporal y restablecimiento de clave.

Propinas y Eventuales se incorporan en la siguiente etapa. Mientras tanto siguen en el portal de Google Apps Script.

## Estructura
| Carpeta / archivo | Qué es |
|---|---|
| `index.html`, `app.js`, `styles.css` | La app. Es estática, sin paso de compilación, e instalable en el celular. |
| `config.js` | URL del proyecto de Supabase y clave **pública**. |
| `vercel.json` | Encabezados de seguridad para la publicación en Vercel. |
| `supabase/sql/` | SQL de referencia. El esquema completo, la seguridad por unidad y el flujo de aprobación están en el historial de migraciones del proyecto de Supabase (`portal_g18_01` a `portal_g18_05`). |
| `supabase/functions/usuarios/` | Función del servidor que crea usuarios y restablece contraseñas. |

## Seguridad
- **Seguridad por filas en la base de datos:** cada gerente solo ve y modifica su unidad. Gerencia General y Administración ven todo.
- **Flujo de aprobación:** solicitar, aprobar y devolver se hacen únicamente con funciones del servidor. Un reporte en aprobación o aprobado no se puede editar.
- **Bitácora de auditoría:** registra todo cambio, con usuario, fecha y valores antes y después.
- **Clave maestra:** la clave `service_role` **nunca** va en este repositorio. Solo existe dentro de Supabase.

## Publicación
Vercel publica cada cambio que llega a la rama `main`. No requiere comandos de compilación (Framework: *Other*).
