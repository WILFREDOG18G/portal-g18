// Portal G18 · Función del servidor «usuarios»
// Crea usuarios del portal y restablece contraseñas. Solo Gerencia General y
// Administración pueden usarla; solo Gerencia General puede crear o tocar
// usuarios de Gerencia General. La clave maestra vive solo en el servidor.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Contraseña temporal legible: sin letras o números que se confundan (0/O, 1/l).
function temporal(): string {
  const a = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => a[x % a.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp(405, { error: "Método no permitido." });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Quién llama
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return resp(401, { error: "Sesión requerida." });
  const { data: u, error: eu } = await admin.auth.getUser(jwt);
  if (eu || !u?.user) return resp(401, { error: "Su sesión expiró. Ingrese de nuevo." });
  const { data: yo } = await admin.from("perfiles").select("id, rol, activo").eq("id", u.user.id).maybeSingle();
  if (!yo?.activo || !["gg", "adm"].includes(yo.rol)) {
    return resp(403, { error: "Solo Gerencia General o Administración pueden gestionar usuarios." });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return resp(400, { error: "Solicitud inválida." }); }
  const accion = String(body.accion || "");

  // 2. Crear usuario
  if (accion === "crear") {
    const email = String(body.email || "").trim().toLowerCase();
    const nombre = String(body.nombre || "").trim();
    const usuario = String(body.usuario || "").trim().toLowerCase();
    const rol = String(body.rol || "");
    const unidad = body.unidad ? String(body.unidad) : null;
    const telefono = body.telefono ? String(body.telefono).replace(/\D/g, "") : null;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return resp(400, { error: "Correo inválido." });
    if (nombre.length < 3) return resp(400, { error: "Escriba el nombre completo." });
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return resp(400, { error: "Usuario inválido: 3 a 30 letras minúsculas, números, punto o guion." });
    if (!["gg", "adm", "gerente"].includes(rol)) return resp(400, { error: "Rol inválido." });
    if (rol === "gerente" && !unidad) return resp(400, { error: "Un gerente debe tener unidad." });
    if (rol === "gg" && yo.rol !== "gg") return resp(403, { error: "Solo Gerencia General puede crear usuarios de Gerencia General." });
    const tel = telefono ? (telefono.length === 8 ? "507" + telefono : telefono) : null;
    if (tel && !/^[0-9]{10,15}$/.test(tel)) return resp(400, { error: "Celular inválido." });

    const clave = temporal();
    const { data: nu, error: ec } = await admin.auth.admin.createUser({
      email, password: clave, email_confirm: true, user_metadata: { nombre, debe_cambiar: true },
    });
    if (ec || !nu?.user) {
      const msg = /already/i.test(ec?.message || "") ? "Ya existe un usuario con ese correo." : (ec?.message || "No se pudo crear.");
      return resp(400, { error: msg });
    }
    const { error: ep } = await admin.from("perfiles").insert({
      id: nu.user.id, usuario, nombre, email, telefono: tel, rol, unidad: rol === "gerente" ? unidad : null, activo: true,
    });
    if (ep) {
      await admin.auth.admin.deleteUser(nu.user.id);
      const msg = /usuario/.test(ep.message) && /duplicate|unique/i.test(ep.message) ? "Ese nombre de usuario ya existe." : ep.message;
      return resp(400, { error: msg });
    }
    await admin.from("bitacora").insert({ tabla: "usuarios", operacion: "CREAR", registro: nu.user.id, por: yo.id, despues: { usuario, nombre, email, rol, unidad } });
    return resp(200, { ok: true, id: nu.user.id, email, clave });
  }

  // 3. Restablecer contraseña (genera una temporal y obliga a cambiarla)
  if (accion === "restablecer") {
    const id = String(body.id || "");
    const { data: t } = await admin.from("perfiles").select("id, rol, email").eq("id", id).maybeSingle();
    if (!t) return resp(404, { error: "Usuario no encontrado." });
    if (t.rol === "gg" && yo.rol !== "gg") return resp(403, { error: "Solo Gerencia General puede restablecer a Gerencia General." });
    const clave = temporal();
    const { error: er } = await admin.auth.admin.updateUserById(id, { password: clave, user_metadata: { debe_cambiar: true } });
    if (er) return resp(400, { error: er.message });
    await admin.from("bitacora").insert({ tabla: "usuarios", operacion: "RESTABLECER", registro: id, por: yo.id });
    return resp(200, { ok: true, email: t.email, clave });
  }

  return resp(400, { error: "Acción desconocida." });
});
