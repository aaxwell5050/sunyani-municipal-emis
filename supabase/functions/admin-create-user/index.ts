import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !serviceKey || !anonKey) return respond({ error: "Server configuration missing" }, 500);
  if (!authorization?.startsWith("Bearer ")) return respond({ error: "Sign-in required" }, 401);
  try {
    const callerResponse = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: authorization } });
    if (!callerResponse.ok) return respond({ error: "Invalid session" }, 401);
    const caller = await callerResponse.json();
    const callerProfileResponse = await fetch(`${url}/rest/v1/profiles?user_id=eq.${encodeURIComponent(caller.id)}&select=role,is_active`, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
    const callerProfiles = await callerProfileResponse.json();
    if (!callerProfileResponse.ok || callerProfiles?.[0]?.role !== "system_admin" || callerProfiles?.[0]?.is_active !== true) return respond({ error: "Only an active System Administrator may create accounts" }, 403);

    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.temporary_password ?? "");
    const fullName = String(body.full_name ?? "").trim();
    const username = body.username ? String(body.username).trim() : null;
    const role = String(body.role ?? "");
    const schoolId = body.school_id || null;
    const circuitId = body.circuit_id || null;
    const roles = ["system_admin", "director", "planning_officer", "circuit_supervisor", "headteacher", "data_entry_officer"];
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "Enter a valid email address" }, 400);
    if (password.length < 12) return respond({ error: "Temporary password must contain at least 12 characters" }, 400);
    if (!fullName || !roles.includes(role)) return respond({ error: "Full name and a valid role are required" }, 400);
    if (["headteacher", "data_entry_officer"].includes(role) && !schoolId) return respond({ error: "Select a school for this account" }, 400);
    if (role === "circuit_supervisor" && !circuitId) return respond({ error: "Select a circuit for this account" }, 400);
    if (role === "system_admin" && (schoolId || circuitId)) return respond({ error: "System administrators are not assigned to a school or circuit" }, 400);

    const createdResponse = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: fullName } }),
    });
    const created = await createdResponse.json();
    if (!createdResponse.ok) return respond({ error: created.msg || created.message || "Unable to create authentication account" }, createdResponse.status);

    const profileResponse = await fetch(`${url}/rest/v1/profiles`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ user_id: created.id, full_name: fullName, username, role, school_id: schoolId, circuit_id: circuitId, is_active: true, must_change_password: true }),
    });
    const profile = await profileResponse.json();
    if (!profileResponse.ok) {
      await fetch(`${url}/auth/v1/admin/users/${created.id}`, { method: "DELETE", headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
      return respond({ error: "Profile creation failed; authentication user was rolled back", details: profile }, 500);
    }
    return respond({ success: true, user_id: created.id, email, role }, 201);
  } catch {
    return respond({ error: "Unexpected server error" }, 500);
  }
});
