import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: "Server configuration is incomplete." });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "Authentication is required." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) {
    return json(401, { error: "Your session is invalid or expired." });
  }

  const { data: callerProfile, error: callerError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (callerError || callerProfile?.role !== "admin") {
    return json(403, { error: "Only an administrator can create accounts." });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: "Request body must be valid JSON." });
  }

  const fullName = String(payload.fullName ?? "").trim();
  const email = String(payload.email ?? "").trim().toLowerCase();
  const password = String(payload.password ?? "");
  const role = String(payload.role ?? "");
  const phone = String(payload.phone ?? "").trim() || null;
  const studentNumber = String(payload.studentNumber ?? "").trim();
  const classId = String(payload.classId ?? "").trim() || null;
  const guardianStudentId = String(payload.guardianStudentId ?? "").trim() || null;

  if (!fullName || !email || !email.includes("@")) {
    return json(400, { error: "Full name and a valid email address are required." });
  }
  if (password.length < 10) {
    return json(400, { error: "Use a password with at least 10 characters." });
  }
  if (!["teacher", "student", "parent"].includes(role)) {
    return json(400, { error: "Role must be teacher, student, or parent." });
  }
  if (role === "student" && !studentNumber) {
    return json(400, { error: "Student number is required for student accounts." });
  }

  const { data: createdAuth, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName }
  });

  if (createError || !createdAuth.user) {
    return json(400, { error: createError?.message ?? "Could not create the account." });
  }

  const userId = createdAuth.user.id;

  const { error: profileError } = await adminClient
    .from("profiles")
    .update({ role, full_name: fullName, phone })
    .eq("id", userId);

  if (profileError) {
    await adminClient.auth.admin.deleteUser(userId);
    return json(500, { error: "Could not save the new account profile." });
  }

  if (role === "student") {
    const { error: studentError } = await adminClient
      .from("students")
      .insert({
        profile_id: userId,
        student_number: studentNumber,
        class_id: classId
      });

    if (studentError) {
      await adminClient.auth.admin.deleteUser(userId);
      return json(400, { error: studentError.message });
    }
  }

  if (role === "parent" && guardianStudentId) {
    const { error: guardianError } = await adminClient
      .from("student_guardians")
      .insert({
        student_id: guardianStudentId,
        guardian_profile_id: userId,
        relationship: "parent",
        is_primary: false
      });

    if (guardianError) {
      await adminClient.auth.admin.deleteUser(userId);
      return json(400, { error: guardianError.message });
    }
  }

  return json(201, {
    user: {
      id: userId,
      email,
      fullName,
      role
    }
  });
});
