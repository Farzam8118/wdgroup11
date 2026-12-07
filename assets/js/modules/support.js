import { supabase } from "../supabase-client.js";
import { openFormDialog, showToast } from "./ui.js";

export function initSupportMessaging({ user }) {
  const section = document.querySelector("#messages");
  if (!section || !user) return;

  let panel = section.querySelector("[data-support-messages]");
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.supportMessages = "true";

    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "گفت‌وگو با مدرسه";

    const description = document.createElement("p");
    description.className = "app-support-description";
    description.textContent = "پیام شما فقط برای اعضای همان گفت‌وگو و کادر مجاز مدرسه نمایش داده می‌شود.";

    const actions = document.createElement("div");
    actions.className = "app-inline-controls";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "app-action-button";
    button.textContent = "＋ پیام جدید به مدرسه";
    button.addEventListener("click", () => {
      openFormDialog({
        title: "ارسال پیام به مدرسه",
        fields: [
          { name: "subject", label: "موضوع", required: true, placeholder: "موضوع پیام" },
          { name: "body", label: "متن پیام", type: "textarea", required: true, rows: 5, fullWidth: true }
        ],
        submitText: "ارسال پیام",
        onSubmit: async (values) => {
          const { data, error } = await supabase.functions.invoke("school-support-message", {
            body: {
              subject: values.subject.trim(),
              body: values.body.trim()
            }
          });
          if (error) throw error;
          if (data?.error) throw new Error(data.error);
          showToast("پیام شما برای مدرسه ارسال شد.");
          await loadConversations();
        }
      });
    });

    actions.append(button);
    const list = document.createElement("div");
    list.className = "app-announcement-list";
    list.dataset.supportList = "true";
    panel.append(heading, description, actions, list);
    section.append(panel);
  }

  async function loadConversations() {
    const list = panel.querySelector("[data-support-list]");
    if (!list) return;

    const { data: participation, error: participationError } = await supabase
      .from("conversation_participants")
      .select("conversation_id")
      .eq("profile_id", user.id);

    if (participationError) throw participationError;

    const ids = [...new Set((participation || []).map((item) => item.conversation_id))];
    if (!ids.length) {
      const empty = document.createElement("p");
      empty.className = "app-empty-state";
      empty.textContent = "هنوز گفت‌وگویی ندارید. برای شروع، پیام جدیدی ارسال کنید.";
      list.replaceChildren(empty);
      return;
    }

    const [conversationsResult, messagesResult] = await Promise.all([
      supabase.from("conversations").select("id,subject,created_at").in("id", ids).order("created_at", { ascending: false }),
      supabase.from("messages").select("id,conversation_id,sender_id,body,sent_at").in("conversation_id", ids).order("sent_at", { ascending: true }).limit(200)
    ]);

    if (conversationsResult.error) throw conversationsResult.error;
    if (messagesResult.error) throw messagesResult.error;

    const messages = new Map();
    (messagesResult.data || []).forEach((item) => {
      const group = messages.get(item.conversation_id) || [];
      group.push(item);
      messages.set(item.conversation_id, group);
    });

    const fragment = document.createDocumentFragment();
    (conversationsResult.data || []).forEach((conversation) => {
      const card = document.createElement("article");
      card.className = "app-conversation-card";

      const title = document.createElement("strong");
      title.textContent = conversation.subject;

      const thread = document.createElement("div");
      thread.className = "app-conversation-thread";
      (messages.get(conversation.id) || []).forEach((message) => {
        const bubble = document.createElement("div");
        bubble.className = message.sender_id === user.id
          ? "app-message-bubble app-message-mine"
          : "app-message-bubble";
        const body = document.createElement("p");
        body.textContent = message.body;
        const time = document.createElement("time");
        time.textContent = new Date(message.sent_at).toLocaleString("fa-IR");
        bubble.append(body, time);
        thread.append(bubble);
      });

      const replyButton = document.createElement("button");
      replyButton.type = "button";
      replyButton.className = "app-row-action";
      replyButton.textContent = "پیام تکمیلی";
      replyButton.addEventListener("click", () => {
        openFormDialog({
          title: `پیام تکمیلی: ${conversation.subject}`,
          fields: [
            { name: "body", label: "متن پیام", type: "textarea", rows: 4, required: true, fullWidth: true }
          ],
          submitText: "ارسال",
          onSubmit: async (values) => {
            const { error } = await supabase.from("messages").insert({
              conversation_id: conversation.id,
              sender_id: user.id,
              body: values.body.trim()
            });
            if (error) throw error;
            showToast("پیام ارسال شد.");
            await loadConversations();
          }
        });
      });

      card.append(title, thread, replyButton);
      fragment.append(card);
    });
    list.replaceChildren(fragment);
  }

  loadConversations().catch((error) => {
    console.error("Support conversation load error:", error);
    showToast("گفت‌وگوها بارگذاری نشدند: " + (error?.message || ""), "error");
  });

  const channel = supabase
    .channel(`support-messages-${user.id}`)
    .on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "messages"
    }, (payload) => {
      if (payload.new?.sender_id !== user.id) {
        loadConversations().catch((error) => console.error(error));
        showToast("پاسخ جدیدی از مدرسه دریافت شد.");
      }
    })
    .subscribe();

  return () => supabase.removeChannel(channel);
}
