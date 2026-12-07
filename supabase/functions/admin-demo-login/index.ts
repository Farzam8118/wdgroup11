import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";

const allowedOriginPattern =
  /^https:\/\/wdgroup11(?:-[a-z0-9-]+)?-afsharabolfazl96-7446\.vercel\.app$/i;

function response(status: number, body: Record<string, unknown>, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      ...(origin ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS"
      } : {})
    }
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") ?? "";
  if (!origin || !allowedOriginPattern.test(origin)) {
    return response(403, { error: "This preview origin is not allowed." }, "");
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin"
      }
    });
  }

  if (request.method !== "POST") {
    return response(405, { error: "Method not allowed." }, origin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return response(400, { error: "Invalid request." }, origin);
  }

  const username = String(payload.username ?? "").trim();
  const password = String(payload.password ?? "");

  // DEMO-ONLY credentials. Do not use this login flow on a public production deployment.
  if (username !== "admin" || password !== "admin") {
    return response(401, { error: "نام کاربری یا رمز عبور اشتباه است." }, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return response(500, { error: "Server configuration is incomplete." }, origin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .limit(1)
    .maybeSingle();

  if (profileError || !profile) {
    return response(503, { error: "Admin account is not configured." }, origin);
  }

  const { data: authUser, error: authUserError } = await adminClient.auth.admin.getUserById(profile.id);
  const email = authUser.user?.email;
  if (authUserError || !email || !authUser.user?.email_confirmed_at) {
    return response(503, { error: "Admin authentication account is not ready." }, origin);
  }

  const { data: linkData, error: linkError } = await adminClient.auth.admin.generateLink({
    type: "magiclink",
    email
  });

  const tokenHash = linkData?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    return response(500, { error: "Could not start the admin session." }, origin);
  }

  return response(200, {
    email,
    token_hash: tokenHash,
    type: "magiclink"
  }, origin);
});
