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

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");

  if (!url || !anonKey || !serviceRoleKey) {
    return json(500, { error: "Server configuration is incomplete." });
  }
  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "Authentication is required." });
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) {
    return json(401, { error: "Your session is invalid or expired." });
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role,full_name")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError || !profile || !["student", "parent"].includes(profile.role)) {
    return json(403, { error: "Only students or parents can open a school support conversation." });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: "Request body must be valid JSON." });
  }

  const subject = String(payload.subject ?? "").trim();
  const body = String(payload.body ?? "").trim();
  if (subject.length < 3 || subject.length > 120 || body.length < 2 || body.length > 5000) {
    return json(400, { error: "Enter a subject (3-120 characters) and a message (2-5000 characters)." });
  }

  const { data: admins, error: adminsError } = await adminClient
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1);

  if (adminsError) return json(500, { error: "Could not locate a school administrator." });
  const adminProfile = admins?.[0];
  if (!adminProfile) return json(503, { error: "No administrator account has been configured yet." });

  const { data: conversation, error: conversationError } = await adminClient
    .from("conversations")
    .insert({
      created_by: authData.user.id,
      subject
    })
    .select("id")
    .single();

  if (conversationError || !conversation) {
    return json(500, { error: "Could not create the conversation." });
  }

  const { error: participantsError } = await adminClient
    .from("conversation_participants")
    .insert([
      { conversation_id: conversation.id, profile_id: authData.user.id },
      { conversation_id: conversation.id, profile_id: adminProfile.id }
    ]);

  if (participantsError) {
    await adminClient.from("conversations").delete().eq("id", conversation.id);
    return json(500, { error: "Could not add conversation participants." });
  }

  const { error: messageError } = await adminClient
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      sender_id: authData.user.id,
      body
    });

  if (messageError) {
    await adminClient.from("conversations").delete().eq("id", conversation.id);
    return json(500, { error: "Could not send the first message." });
  }

  return json(201, {
    conversation_id: conversation.id,
    subject,
    message: "Your message has been sent to the school."
  });
});
