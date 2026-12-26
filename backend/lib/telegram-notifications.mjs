import { randomUUID } from "node:crypto";

// No FK: erasure must leave an ID-only notification after the account is gone.
export function enqueueAccountNotification(db, account, type, { method, actor = "admin_token", now = Date.now() } = {}) {
  const payload = type === "erased" ? {} : {
    name: account.display_name, email: account.email, role: account.role,
    referralSource: account.referral_source, method,
    status: method === "google" ? "active" : account.status, actor,
  };
  enqueue(db, account.id, type, payload, now);
}

function enqueue(db, accountId, type, payload, now) {
  db.prepare(`INSERT INTO telegram_notifications
    (id, account_id, type, payload, created_at, next_attempt_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(randomUUID(), accountId, type, JSON.stringify(payload), new Date(now).toISOString(), now);
}

// Money and subscription events. `type` is a key of BILLING_TITLES.
export function enqueueBillingNotification(db, accountId, type, details = {}, { now = Date.now() } = {}) {
  const account = db.prepare("SELECT display_name, email, status FROM accounts WHERE id = ?").get(accountId);
  if (!account || account.status === "purged") return;
  enqueue(db, accountId, type, { name: account.display_name, email: account.email, ...details }, now);
}

// Support mailbox events (lib/mailbox-watch.mjs). A letter from a registered
// user carries the account id, so erasing the account clears it from the queue.
export function enqueueMailNotification(db, type, payload, { accountId = "", now = Date.now() } = {}) {
  enqueue(db, accountId, type, payload, now);
}

const BILLING_TITLES = {
  subscription_trial: "💳 Оформлена подписка (пробный период)",
  payment_first: "💰 Покупка подписки",
  payment_renewal: "💰 Списание по подписке",
  subscription_cancel_scheduled: "⚠️ Пользователь отменил подписку",
  subscription_cancel_undone: "✅ Пользователь передумал отменять подписку",
  subscription_past_due: "⚠️ Не прошла оплата подписки",
  subscription_paused: "⏸ Подписка приостановлена",
  subscription_canceled: "⛔️ Подписка закончилась",
  subscription_plan_changed: "🔁 Пользователь сменил тариф",
  refund: "↩️ Возврат денег",
  chargeback: "🚨 Спор по платежу (chargeback)",
};
const PLAN_NAMES = { monthly: "Месяц", half_year: "Полгода", annual: "Год" };
const TIME_ZONE = "Europe/Ljubljana";

// Plain text, bounded fields: user input cannot inject Telegram formatting.
const clean = (value, max = 180) => String(value ?? "").replace(/[\r\n\t]/g, " ").slice(0, max);
const formatTime = (iso) =>
  `${new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, dateStyle: "short", timeStyle: "medium" }).format(new Date(iso))} (Любляна)`;
const formatDay = (iso) => new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, dateStyle: "long" }).format(new Date(iso));
const formatMoney = (minor, currency) => `${(minor / 100).toFixed(2).replace(".", ",")} ${clean(currency, 8)}`.trim();

export function formatNotification(row) {
  const p = JSON.parse(row.payload);
  if (BILLING_TITLES[row.type]) return formatBilling(row, p);
  if (row.type.startsWith("mail")) return formatMail(p, row.type);
  return formatAccountNotification(row);
}

function formatBilling(row, p) {
  const lines = [BILLING_TITLES[row.type], `${clean(p.name)} · ${clean(p.email)}`];
  if (p.plan && p.plan !== "unknown") lines.push(`Тариф: ${PLAN_NAMES[p.plan] ?? clean(p.plan)}`);
  if (p.amountMinor != null) lines.push(`Сумма: ${formatMoney(p.amountMinor, p.currency)}`);
  if (p.until) lines.push(`Доступ до: ${formatDay(p.until)}`);
  lines.push(`ID: ${row.account_id}`, `Время: ${formatTime(row.created_at)}`);
  return lines.join("\n");
}

function formatMail(p, type) {
  if (type === "mail_failed") {
    return `🔴 Не могу проверить почту ${clean(p.mailbox)}\nПричина: ${clean(p.reason)}\nПродолжаю пробовать; о новых письмах пока не узнаю.`;
  }
  if (type === "mail_summary") {
    const lines = [
      `📬 Почта ${clean(p.mailbox)} подключена. Писем за ${p.days} дней:`,
      `от пользователей Mironium — ${p.fromUsers}`,
      `от других людей — ${p.fromOthers}${p.omitted ? ` (показаны последние ${p.fromOthers - p.omitted})` : ""}`,
      `рассылок и автоматических — ${p.automatic} (не показываю)`,
    ];
    return lines.join("\n");
  }
  return [
    p.registered ? "✉️ Письмо от пользователя" : "✉️ Письмо (адреса нет среди пользователей)",
    [p.name, p.email].filter(Boolean).map((v) => clean(v)).join(" · "),
    `Тема: ${clean(p.subject) || "без темы"}`,
    `Получено: ${formatTime(p.receivedAt)}`,
  ].join("\n");
}

export function formatAccountNotification(row) {
  const p = JSON.parse(row.payload);
  const title = { registered: "🟢 Новый пользователь", archived: "🗑 Аккаунт удалён (перенесён в архив)", erased: "❌ Аккаунт стёрт безвозвратно" }[row.type];
  const lines = [title];
  if (row.type !== "erased") {
    lines.push(`${clean(p.name)} · ${clean(p.email)}`);
    if (row.type === "registered") {
      lines.push(`Роль: ${{ parent: "родитель", specialist: "специалист" }[p.role] ?? clean(p.role)}`);
      lines.push(`Регистрация: ${p.method === "google" ? "Google, аккаунт активен" : "email, ожидает подтверждения"}`);
      lines.push(`Источник: ${clean(p.referralSource)}`);
    }
  }
  if (row.type !== "registered") lines.push(`Кто удалил: ${p.actor === "self" ? "пользователь" : "администратор"}`);
  lines.push(`ID: ${row.account_id}`);
  lines.push(`Время: ${formatTime(row.created_at)}`);
  return lines.join("\n");
}

export function createTelegramDispatcher(db, {
  token, chatId, fetchImpl = fetch, now = Date.now, logger = console,
} = {}) {
  let running = false;
  return async function dispatch() {
    if (running || !token || !chatId) return;
    running = true;
    try {
      // Bound work per tick; pace requests to the same private chat.
      const rows = db.prepare(`SELECT * FROM telegram_notifications
        WHERE next_attempt_at <= ? ORDER BY created_at, rowid LIMIT 1`).all(now());
      for (const row of rows) {
        let retrySeconds = 0;
        let errorCode = "network";
        try {
          const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text: formatNotification(row) }),
            signal: AbortSignal.timeout(10_000),
          });
          const result = await response.json();
          if (!response.ok || result.ok !== true) {
            retrySeconds = Math.max(0, Number(result.parameters?.retry_after) || 0);
            errorCode = String(response.status);
            throw new Error("Telegram rejected notification");
          }
          // Successful delivery does not retain a second copy of personal data.
          db.prepare("DELETE FROM telegram_notifications WHERE id=?").run(row.id);
        } catch {
          const delay = Math.max(retrySeconds * 1000, Math.min(3_600_000, 5000 * 2 ** Math.min(row.attempts, 10)));
          db.prepare(`UPDATE telegram_notifications SET attempts=attempts+1, next_attempt_at=? WHERE id=?`)
            .run(now() + delay, row.id);
          // Never log a fetch error: it can contain the bot token in its URL.
          logger.warn(`[telegram] notification ${row.id} failed (${errorCode}); retry scheduled`);
        }
      }
    } finally {
      running = false;
    }
  };
}

export function startTelegramNotifications(db, env = process.env) {
  if (env.TELEGRAM_ACCOUNT_NOTIFICATIONS !== "1") return;
  if (!env.FEEDBACK_BOT_TOKEN || !/^\d+$/.test(env.FEEDBACK_BOT_OWNER_ID ?? "")) {
    console.warn("[telegram] account notifications disabled: missing bot token or private owner ID");
    return;
  }
  const dispatch = createTelegramDispatcher(db, { token: env.FEEDBACK_BOT_TOKEN, chatId: env.FEEDBACK_BOT_OWNER_ID });
  const tick = () => dispatch().catch(() => console.warn("[telegram] queue processing failed"));
  const timer = setInterval(tick, 1500);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
