import { createHmac, timingSafeEqual } from "node:crypto";
import { callTelegram, rememberLetter } from "./telegram-notifications.mjs";
import { mailboxConfig } from "./mailbox-watch.mjs";

// The owner answers a support letter by replying to the bot's message about it.
// Telegram delivers that reply to POST /api/telegram/webhook; it is emailed
// from the support address as an answer in the same mail thread.

const REASSERT_MS = 10 * 60_000;

// Derived from the bot token, so there is no extra secret to configure.
export function telegramWebhookSecret(token) {
  return createHmac("sha256", token).update("mironium-telegram-webhook").digest("hex");
}

export function isTelegramWebhookAuthentic(header, token) {
  if (!token || typeof header !== "string") return false;
  const expected = Buffer.from(telegramWebhookSecret(token));
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const escapeHtml = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function buildReplyEmail(letter, text, { from }) {
  const subject = letter.subject.replace(/[\r\n]+/g, " ").trim();
  return {
    from, replyTo: from, to: letter.reply_to,
    subject: /^re:/i.test(subject) ? subject : `Re: ${subject || "ваше письмо"}`,
    text,
    html: `<div style="font:16px/1.5 Arial,Helvetica,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</div>`,
    ...(letter.message_id ? { headers: {
      "In-Reply-To": letter.message_id, References: letter.reference_ids || letter.message_id,
    } } : {}),
  };
}

// send(payload, idempotencyKey) emails the answer.
export function createSupportReplies(db, { token, ownerId, from, send, fetchImpl = fetch, logger = console }) {
  return async function handleUpdate(update) {
    const message = update?.message;
    // Only the owner's private chat: the bot is also in the testers group.
    if (!token || !ownerId || !message || message.chat?.type !== "private" || String(message.from?.id) !== String(ownerId)) return;

    const answer = async (text) => {
      try {
        return await callTelegram(token, "sendMessage", {
          chat_id: ownerId, text, reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
        }, fetchImpl);
      } catch (err) {
        logger.warn(`[support] confirmation not delivered (${err.code ?? "internal"})`);
        return null;
      }
    };

    const repliedTo = message.reply_to_message?.message_id;
    const letter = repliedTo && db.prepare("SELECT * FROM support_letters WHERE telegram_message_id = ?").get(repliedTo);
    if (!letter) return void await answer("Никому не отправлено. Чтобы ответить человеку, нажмите «Ответить» на сообщении с его письмом.");
    if (!message.text) return void await answer("❌ Не отправлено: пока умею отправлять только текст, без фото, файлов и голосовых.");

    // The key makes a repeated delivery of the same Telegram message, and the
    // second attempt after a timeout, send one email.
    const email = buildReplyEmail(letter, message.text, { from });
    const key = `support-reply-${ownerId}-${message.message_id}`;
    let failure;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { await send(email, key); failure = null; break; } catch (err) { failure = err; }
    }
    if (failure) {
      logger.warn(`[support] reply not sent (${failure.resendStatus ?? "network"})`);
      return void await answer(failure.resendStatus
        ? `❌ Письмо не отправлено (ошибка почтового сервиса ${failure.resendStatus}). Попробуйте ответить ещё раз позже.`
        : "⚠️ Почтовый сервис не ответил, письмо могло не уйти. Попробуйте ответить ещё раз позже.");
    }
    const confirmation = await answer(`✅ Отправлено на ${letter.reply_to}`);
    // Answering the confirmation or one's own message continues the same conversation.
    const link = { accountId: letter.account_id, replyTo: letter.reply_to, subject: letter.subject, messageId: letter.message_id, references: letter.reference_ids };
    for (const id of [message.message_id, confirmation?.message_id]) rememberLetter(db, id, link);
  };
}

// Points the bot's updates at this server. Repeated, because anything else
// polling with the same token (the old testers' feedback bot) removes the webhook.
export function keepTelegramWebhook({ baseUrl, env = process.env, fetchImpl = fetch, logger = console }) {
  const token = env.FEEDBACK_BOT_TOKEN;
  if (!token || !mailboxConfig(env) || !baseUrl.startsWith("https://")) return;
  const register = () => callTelegram(token, "setWebhook", {
    url: `${baseUrl}/api/telegram/webhook`, secret_token: telegramWebhookSecret(token), allowed_updates: ["message"],
  }, fetchImpl).catch((err) => logger.warn(`[support] webhook not registered (${err.code ?? "internal"})`));
  setInterval(register, REASSERT_MS).unref();
  return register();
}
