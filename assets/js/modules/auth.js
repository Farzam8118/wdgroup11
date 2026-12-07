import { supabase } from "../supabase-client.js";

const ROLE_ROUTES = {
  admin: "./school-panel/index.html",
  student: "./student-panel/index.html",
  parent: "./parent-panel/index.html"
};

const ROLE_LABELS = {
  admin: "مدیر مدرسه",
  student: "دانش‌آموز",
  parent: "والدین",
  teacher: "معلم"
};

function showLoginMessage(panel, message, isError = true) {
  let note = panel.querySelector(".login-feedback");
  if (!note) {
    note = document.createElement("p");
    note.className = "login-feedback";
    const title = panel.querySelector("h3");
    title?.insertAdjacentElement("afterend", note);
  }
  note.textContent = message;
  note.dataset.state = isError ? "error" : "success";
}

function getCredentials(identifier, password) {
  const email = identifier.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("برای این نقش ایمیل معتبر و رمز عبور حساب را وارد کنید.");
  }
  return { email, password };
}

export function initLoginPage() {
  document.querySelectorAll(".login-form").forEach((panel) => {
    const username = panel.querySelector('input[type="email"], input[type="text"]');
    const password = panel.querySelector('input[type="password"]');
    const submit = panel.querySelector(".submit-link");
    const role = panel.dataset.loginRole || (panel.id === "admin-login" ? "admin" : panel.id.replace("-login", ""));

    if (!username || !password || !submit || !ROLE_ROUTES[role]) return;

    submit.addEventListener("click", async (event) => {
      event.preventDefault();
      const identifier = username.value.trim();
      const secret = password.value;

      if (!identifier || !secret) {
        showLoginMessage(panel, role === "admin" ? "نام کاربری و رمز عبور را کامل وارد کنید." : "ایمیل و رمز عبور را کامل وارد کنید.");
        (!identifier ? username : password).focus();
        return;
      }

      submit.classList.add("is-loading");
      submit.setAttribute("aria-disabled", "true");
      showLoginMessage(panel, "در حال بررسی اطلاعات ورود...", false);

      try {
        let authenticatedUser;

        if (role === "admin") {
          const { data: loginData, error: loginError } = await supabase.functions.invoke(
            "admin-demo-login",
            { body: { username: identifier, password: secret } }
          );
          if (loginError) throw loginError;

          const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
            email: loginData.email,
            token_hash: loginData.token_hash,
            type: "magiclink"
          });
          if (verifyError) throw verifyError;
          authenticatedUser = verified.user;
        } else {
          const { data, error } = await supabase.auth.signInWithPassword(
            getCredentials(identifier, secret)
          );
          if (error) throw error;
          authenticatedUser = data.user;
        }

        if (!authenticatedUser) {
          throw new Error("ورود انجام نشد. دوباره تلاش کنید.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role, full_name")
          .eq("id", authenticatedUser.id)
          .maybeSingle();

        if (profileError) throw profileError;

        if (!profile || profile.role !== role) {
          await supabase.auth.signOut();
          throw new Error("این حساب اجازه ورود به پنل انتخاب‌شده را ندارد.");
        }

        window.location.assign(ROLE_ROUTES[role]);
      } catch (error) {
        showLoginMessage(
          panel,
          error?.message || "ورود انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید."
        );
      } finally {
        submit.classList.remove("is-loading");
        submit.removeAttribute("aria-disabled");
      }
    });
  });
}

function roleForCurrentPath() {
  const path = window.location.pathname;
  if (path.includes("/school-panel/")) return "admin";
  if (path.includes("/student-panel/")) return "student";
  if (path.includes("/parent-panel/")) return "parent";
  return null;
}

function addLogoutButton(role) {
  const holder =
    document.querySelector(".topbar-actions") ||
    document.querySelector(".top-actions");

  if (!holder || holder.querySelector("[data-school-logout]")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "school-auth-logout";
  button.dataset.schoolLogout = "true";
  button.textContent = "خروج از حساب";

  button.addEventListener("click", async () => {
    button.disabled = true;
    const { error } = await supabase.auth.signOut();
    if (error) {
      button.disabled = false;
      window.alert("خروج انجام نشد. دوباره تلاش کنید.");
      return;
    }
    window.location.replace("../index.html");
  });

  holder.append(button);
}

export async function enforcePanelRole() {
  const requiredRole = roleForCurrentPath();
  if (!requiredRole) return null;

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      window.location.replace("../index.html?auth=required");
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, full_name")
      .eq("id", sessionData.session.user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || profile.role !== requiredRole) {
      await supabase.auth.signOut();
      window.location.replace("../index.html?auth=wrong-role");
      return null;
    }

    addLogoutButton(requiredRole);
    document.body.dataset.authenticatedRole = requiredRole;

    const nameTarget =
      document.querySelector(".user-info strong") ||
      document.querySelector(".topbar h1");

    if (nameTarget && profile.full_name) {
      nameTarget.textContent = profile.full_name;
    }

    return { user: sessionData.session.user, profile };
  } catch (error) {
    console.error("Panel authentication error:", error);
    window.location.replace("../index.html?auth=error");
    return null;
  }
}
