import { RESEND_API_KEY, RESEND_API_URL, SMTP_FROM, APP_BASE_URL, LEGAL_DOCS_VERSION } from "./config.mjs";
import { localeFor, uiFallbackChain } from "../../shared/ui-languages.mjs";
import { EmailBudgetExceeded } from "./email-budget.mjs";

// Daily send budget (see email-budget.mjs); wired up by server.mjs.
// Purchase confirmations carry the legally required post-payment notice and
// are rare, so they are counted but never held back.
// The subscription emails are promised by the terms (reminder before the
// first charge), so they are exempt too.
const BUDGET_EXEMPT_KINDS = new Set(["purchase_confirmation", "subscription_started", "trial_ending", "support_reply"]);
let budget = null;
export function setEmailBudget(b) { budget = b; }

async function sendEmail({ to, subject, text, html, kind, from = SMTP_FROM, replyTo, idempotencyKey, headers }) {
  if (!RESEND_API_KEY) {
    console.log("[mailer] (dev) email:", subject, "→", to);
    return;
  }
  if (budget && !BUDGET_EXEMPT_KINDS.has(kind) && !budget.canSend()) throw new EmailBudgetExceeded();

  const res = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({ from, to, subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}), ...(headers ? { headers } : {}) }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    // Every call site here .catch(console.error)s this, so whatever ends
    // up in the message lands in server logs -- Resend's error body can
    // echo back request fields (recipient address, subject) depending on
    // the failure, so this is capped rather than logged verbatim. The
    // status code alone is normally enough to tell "bad request" from
    // "Resend is down" from "rate limited".
    const body = await res.text().catch(() => "");
    const err = new Error(`Resend API error ${res.status}: ${body.slice(0, 200)}`);
    err.resendStatus = res.status;
    throw err;
  }
  budget?.record(kind);
  const result = typeof res.json === "function" ? await res.json().catch(() => ({})) : {};
  return result.id ?? null;
}

export async function sendDeletionSurveyEmail(payload, idempotencyKey) {
  if (!RESEND_API_KEY) throw new Error("Deletion survey email requires a configured sender");
  return sendEmail({ ...payload, kind: "deletion_survey", idempotencyKey });
}

// The owner's answer to a letter, written in Telegram (support-replies.mjs).
export async function sendSupportReplyEmail(payload, idempotencyKey) {
  if (!RESEND_API_KEY) throw new Error("Support reply requires a configured sender");
  return sendEmail({ ...payload, kind: "support_reply", idempotencyKey });
}

// The two letters of signing in: one button each, in the language of the
// screen that asked for them (server.mjs, letterLanguage).
const ACCOUNT_EMAIL = {
  ru: {
    verification: { subject: "Подтвердите email — Mironium", text: "Добро пожаловать в Mironium! Подтвердите свой адрес, чтобы войти.", button: "Подтвердить email", note: "Ссылка действует 24 часа. Если вы не регистрировались, проигнорируйте это письмо." },
    password_reset: { subject: "Сброс пароля Mironium", text: "Чтобы задать новый пароль, откройте ссылку.", button: "Задать новый пароль", note: "Ссылка действует 1 час. Если вы не запрашивали сброс, проигнорируйте это письмо." },
    fallback: "Если кнопка не открывается, скопируйте адрес в браузер:",
  },
  sl: {
    verification: { subject: "Potrdite e-poštni naslov — Mironium", text: "Dobrodošli v Mironiumu! Za prijavo potrdite svoj e-poštni naslov.", button: "Potrdi e-poštni naslov", note: "Povezava velja 24 ur. Če se niste registrirali, to sporočilo prezrite." },
    password_reset: { subject: "Ponastavitev gesla — Mironium", text: "Za nastavitev novega gesla odprite povezavo.", button: "Nastavi novo geslo", note: "Povezava velja 1 uro. Če ponastavitve niste zahtevali, to sporočilo prezrite." },
    fallback: "Če se gumb ne odpre, kopirajte naslov v brskalnik:",
  },
  en: {
    verification: { subject: "Confirm your email — Mironium", text: "Welcome to Mironium! Confirm your email address to sign in.", button: "Confirm email", note: "The link works for 24 hours. If you did not sign up, ignore this email." },
    password_reset: { subject: "Reset your Mironium password", text: "Open the link to set a new password.", button: "Set a new password", note: "The link works for 1 hour. If you did not ask for this, ignore this email." },
    fallback: "If the button does not open, copy this address into your browser:",
  },
};

function sendAccountEmail(kind, to, url, language) {
  const lang = uiFallbackChain(language).find((code) => ACCOUNT_EMAIL[code]);
  const { [kind]: t, fallback } = ACCOUNT_EMAIL[lang];
  return sendEmail({
    kind, to, subject: t.subject,
    text: `${t.text}\n\n${url}\n\n${t.note}`,
    html: `<div lang="${lang}" style="max-width:480px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c3634">`
      + `<p style="margin:0 0 24px;font-size:22px;font-weight:bold">Mironium</p><p>${t.text}</p>`
      + `<p style="margin:28px 0"><a href="${url}" style="display:inline-block;padding:15px 28px;border-radius:26px;background:#f2c45a;color:#06171d;font-weight:bold;text-decoration:none">${t.button}</a></p>`
      + `<p style="font-size:14px;color:#5f6b69">${t.note}</p><p style="font-size:13px;color:#5f6b69">${fallback}<br><a href="${url}" style="color:#2a6b60;word-break:break-all">${url}</a></p></div>`,
  });
}

export const sendPasswordResetEmail = (email, resetToken, language) =>
  sendAccountEmail("password_reset", email, `${APP_BASE_URL}/reset?token=${resetToken}`, language);

export async function sendMaterialsLinkEmail(email, material, rawToken) {
  const downloadUrl = `${APP_BASE_URL}/api/materials/download?token=${rawToken}`;

  await sendEmail({
    kind: "materials_link",
    to: email,
    subject: `«${material.title}» — Mironium`,
    text: `Ваш файл «${material.title}» готов:\n\n${downloadUrl}\n\nСсылка действует 30 дней, можно открывать несколько раз.`,
    html: `<p>Ваш файл «${material.title}» готов:</p><p><a href="${downloadUrl}">Скачать PDF</a></p><p>Ссылка действует 30 дней, можно открывать несколько раз.</p>`,
  });
}

export const sendEmailVerificationEmail = (email, rawToken, language) =>
  sendAccountEmail("verification", email, `${APP_BASE_URL}/verify-email?token=${rawToken}`, language);

// Letters about access, in the account's interface language.
const ACCESS_EMAIL = {
  ru: {
    plans: { trial: "пробный период", monthly: "Месяц", half_year: "Полгода", annual: "Год", free_grant: "промо-доступ" },
    promo: {
      subject: (o) => `Промокод ${o.code} активирован — Mironium`,
      text: (o) => `Промокод ${o.code} активирован.\n\nДоступ ко всем занятиям Mironium открыт до ${o.until}.\n\nОплата не потребуется — карта не привязывается, автоматических списаний нет. После ${o.until} доступ к платным темам будет ограничен, продлить можно будет вручную в приложении.`,
    },
    days5: {
      subject: () => "Доступ закончится через 5 дней — Mironium",
      text: (o) => `Ваш доступ (${o.plan}) действует до ${o.until} — осталось около 5 дней. Продление не происходит автоматически: чтобы не потерять доступ к платным темам, продлите его вручную в приложении.`,
    },
    days1: {
      subject: () => "Доступ закончится завтра — Mironium",
      text: (o) => `Ваш доступ (${o.plan}) действует до ${o.until} — остался последний день. Продление не происходит автоматически: продлите доступ в приложении, если хотите заниматься дальше.`,
    },
    expired: {
      subject: () => "Доступ к платным темам закончился — Mironium",
      text: (o) => `Доступ (${o.plan}) закончился ${o.until}. Платные темы теперь недоступны. Вы можете продлить доступ в любой момент в приложении.`,
    },
  },
  sl: {
    plans: { trial: "preizkusno obdobje", monthly: "Mesec", half_year: "Pol leta", annual: "Leto", free_grant: "promocijski dostop" },
    promo: {
      subject: (o) => `Promocijska koda ${o.code} je aktivirana — Mironium`,
      text: (o) => `Promocijska koda ${o.code} je aktivirana.\n\nDostop do vseh vaj Mironium je odprt do ${o.until}.\n\nPlačilo ni potrebno: kartica ni povezana, samodejnih bremenitev ni. Po ${o.until} bo dostop do plačljivih tem omejen, podaljšate ga lahko ročno v aplikaciji.`,
    },
    days5: {
      subject: () => "Dostop se izteče čez 5 dni — Mironium",
      text: (o) => `Vaš dostop (${o.plan}) velja do ${o.until}, ostalo je približno 5 dni. Dostop se ne podaljša samodejno: če želite obdržati plačljive teme, ga podaljšajte ročno v aplikaciji.`,
    },
    days1: {
      subject: () => "Dostop se izteče jutri — Mironium",
      text: (o) => `Vaš dostop (${o.plan}) velja do ${o.until}, ostal je zadnji dan. Dostop se ne podaljša samodejno: če želite nadaljevati z vajami, ga podaljšajte v aplikaciji.`,
    },
    expired: {
      subject: () => "Dostop do plačljivih tem se je iztekel — Mironium",
      text: (o) => `Dostop (${o.plan}) se je iztekel ${o.until}. Plačljive teme zdaj niso na voljo. Dostop lahko kadar koli podaljšate v aplikaciji.`,
    },
  },
  en: {
    plans: { trial: "trial period", monthly: "Monthly", half_year: "Six months", annual: "Yearly", free_grant: "promo access" },
    promo: {
      subject: (o) => `Promo code ${o.code} is active — Mironium`,
      text: (o) => `Promo code ${o.code} is active.\n\nYou have access to all Mironium lessons until ${o.until}.\n\nThere is nothing to pay: no card is linked and nothing is charged automatically. After ${o.until} access to paid topics will be limited; you can extend it yourself in the app.`,
    },
    days5: {
      subject: () => "Your access ends in 5 days — Mironium",
      text: (o) => `Your access (${o.plan}) runs until ${o.until}, about 5 days from now. It does not renew automatically: to keep the paid topics, extend it in the app.`,
    },
    days1: {
      subject: () => "Your access ends tomorrow — Mironium",
      text: (o) => `Your access (${o.plan}) runs until ${o.until}, so this is the last day. It does not renew automatically: extend it in the app if you want to go on.`,
    },
    expired: {
      subject: () => "Your access to paid topics has ended — Mironium",
      text: (o) => `Your access (${o.plan}) ended on ${o.until}. Paid topics are no longer available. You can extend your access in the app at any time.`,
    },
  },
};

function sendAccessEmail(kind, to, letter, language, { endsAt, plan, code }) {
  const lang = uiFallbackChain(language).find((item) => ACCESS_EMAIL[item]);
  const t = ACCESS_EMAIL[lang];
  const o = {
    code, plan: t.plans[plan] ?? plan,
    until: endsAt ? new Date(endsAt).toLocaleDateString(localeFor(lang), { day: "numeric", month: "long", year: "numeric" }) : "",
  };
  const text = t[letter].text(o);
  return sendEmail({ kind, to, subject: t[letter].subject(o), text, html: paragraphsHtml(text) });
}

// Sent right after a promo code (e.g. the Instagram INSTAGRAM31 campaign)
// is redeemed -- this is the durable record of exactly what access was
// granted and until when, independent of the in-app success screen.
export const sendPromoGrantEmail = (email, { code, endsAt, language }) =>
  sendAccessEmail("promo_grant", email, "promo", language, { code, endsAt });

// Sent -5d, -1d before a paid/promo period ends, and once right after it
// has ended -- see scripts/entitlement-reminder-loop.mjs, which decides
// when to call this (this function itself just sends one email).
export const sendEntitlementReminderEmail = (email, { kind, endsAt, plan, language }) =>
  sendAccessEmail("entitlement_reminder", email, ["days5", "days1"].includes(kind) ? kind : "expired", language, { endsAt, plan });

// Durable purchase record, sent once a paid order is confirmed by a
// provider webhook (see backend/lib/billing-orchestrator.mjs).
const SELLER_LINE = "SMART SOLUTIONS d.o.o., Kamnica 11B, 1262 Dol pri Ljubljani, Slovenija";

const PURCHASE_EMAIL = {
  ru: {
    plans: { monthly: "Месяц", half_year: "Полгода", annual: "Год" },
    dateLocale: "ru-RU",
    subject: "Оплата получена — Mironium",
    thanks: "Спасибо за покупку!",
    seller: `Продавец: ${SELLER_LINE}, НДС SI98748092`,
    plan: "План", amount: "Сумма (с НДС)", until: "Доступ действует до",
    oneTime: (until) => `Это разовая оплата — карта не сохраняется, повторных списаний не будет. После ${until} доступ к платным темам закончится, продлить можно будет вручную.`,
    withdrawal: "Перед оплатой вы согласились на немедленное предоставление доступа к цифровому контенту и подтвердили, что с этого момента утрачиваете право на отказ от покупки в течение 14 дней. Случаи, когда деньги возвращаются, описаны на странице «Возврат средств».",
    terms: "Условия использования", refunds: "Возврат средств", version: "версия",
    pathPrefix: "",
  },
  sl: {
    plans: { monthly: "Mesec", half_year: "Pol leta", annual: "Leto" },
    dateLocale: "sl-SI",
    subject: "Plačilo prejeto — Mironium",
    thanks: "Hvala za nakup!",
    seller: `Prodajalec: ${SELLER_LINE}, ID za DDV SI98748092`,
    plan: "Paket", amount: "Znesek (z DDV)", until: "Dostop velja do",
    oneTime: (until) => `Gre za enkratno plačilo — kartica se ne shrani, ponovnih bremenitev ne bo. Po ${until} se dostop do plačljivih tem zaključi, podaljšate ga lahko ročno.`,
    withdrawal: "Pred plačilom ste privolili v takojšnjo dobavo digitalne vsebine in potrdili, da s tem izgubite pravico do odstopa od pogodbe v 14 dneh. Primeri, ko vrnemo kupnino, so opisani na strani »Vračilo kupnine«.",
    terms: "Splošni pogoji uporabe", refunds: "Vračilo kupnine", version: "različica",
    pathPrefix: "/sl",
  },
};

// EU Consumer Rights Directive art. 8(7): the confirmation of a distance
// contract, on a durable medium, must record the consumer's prior consent
// to immediate supply of digital content and their acknowledgment that the
// right of withdrawal is thereby lost. Checkout refuses to create an order
// without that consent (digitalContentAck), so every paid purchase reaching
// this email has given it. Sent in the language the consent was given in.
export async function sendPurchaseConfirmationEmail(email, { plan, amountMinor, currency, endsAt, locale = "ru", legalDocsVersion = LEGAL_DOCS_VERSION }) {
  const t = PURCHASE_EMAIL[locale] ?? PURCHASE_EMAIL.ru;
  const planLabel = t.plans[plan] ?? plan;
  const amount = `${(amountMinor / 100).toFixed(2)} ${currency}`;
  const until = endsAt ? new Date(endsAt).toLocaleDateString(t.dateLocale, { day: "numeric", month: "long", year: "numeric" }) : "";
  const termsUrl = `${APP_BASE_URL}${t.pathPrefix}/terms`;
  const refundsUrl = `${APP_BASE_URL}${t.pathPrefix}/refunds`;
  await sendEmail({
    kind: "purchase_confirmation",
    to: email,
    subject: t.subject,
    text: `${t.thanks}\n\n${t.seller}\n${t.plan}: ${planLabel}\n${t.amount}: ${amount}\n${t.until}: ${until}\n\n${t.oneTime(until)}\n\n${t.withdrawal}\n\n${t.terms} (${t.version} ${legalDocsVersion}): ${termsUrl}\n${t.refunds}: ${refundsUrl}`,
    html: `<p>${t.thanks}</p><ul><li>${t.seller}</li><li>${t.plan}: ${planLabel}</li><li>${t.amount}: ${amount}</li><li>${t.until}: ${until}</li></ul><p>${t.oneTime(until)}</p><p>${t.withdrawal}</p><p><a href="${termsUrl}">${t.terms}</a> (${t.version} ${legalDocsVersion}) · <a href="${refundsUrl}">${t.refunds}</a></p>`,
  });
}

// ─── Paddle subscription emails (terms §5–8, 2026-12-14) ───────────────────
// Paddle, the seller, sends its own receipt; these two say what our terms
// promise: what was taken out and when the card is charged (confirmation),
// and a reminder before the first charge after the free trial.

const SUBSCRIPTION_EMAIL = {
  ru: {
    dateLocale: "ru-RU",
    plans: { monthly: "Месяц", half_year: "Полгода", annual: "Год" },
    every: { monthly: "каждый месяц", half_year: "каждые полгода", annual: "каждый год" },
    startedSubject: "Подписка оформлена — Mironium",
    startedTrial: (o) => `Подписка Mironium оформлена: тариф «${o.plan}», ${o.amount}.\n\nПробный период до ${o.date}. До этого дня с карты ничего не спишется. ${o.date} будет списано ${o.amount}, дальше подписка продлевается автоматически ${o.every}. За несколько дней до первого списания мы пришлём напоминание.`,
    startedPaid: (o) => `Подписка Mironium оформлена: тариф «${o.plan}», ${o.amount}. Подписка продлевается автоматически ${o.every}, следующее списание ${o.date}.`,
    trialSubject: "Скоро закончится пробный период — Mironium",
    trial: (o) => `Пробный период Mironium заканчивается ${o.date}. В этот день с вашей карты будет списано ${o.amount} за тариф «${o.plan}», дальше подписка будет продлеваться автоматически ${o.every}.\n\nЕсли не хотите продолжать, отмените подписку до ${o.date}, и ничего не спишется.`,
    cancel: "Отменить подписку можно в любой момент: в приложении «Аккаунт → Подписка → Управлять подпиской» или письмом на hello@mironium.com.",
    seller: "Оплату принимает Paddle.com Market Ltd как продавец (Merchant of Record). Сервис предоставляет SMART SOLUTIONS d.o.o., Kamnica 11B, 1262 Dol pri Ljubljani, Slovenija.",
    terms: "Условия использования", refunds: "Возврат средств", version: "версия", pathPrefix: "",
  },
  sl: {
    dateLocale: "sl-SI",
    plans: { monthly: "Mesec", half_year: "Pol leta", annual: "Leto" },
    every: { monthly: "vsak mesec", half_year: "vsakih šest mesecev", annual: "vsako leto" },
    startedSubject: "Naročnina je sklenjena — Mironium",
    startedTrial: (o) => `Naročnina na Mironium je sklenjena: paket »${o.plan}«, ${o.amount}.\n\nPreizkusno obdobje traja do ${o.date}. Do tega dne kartica ne bo bremenjena. ${o.date} bo bremenjeno ${o.amount}, nato se naročnina samodejno podaljšuje ${o.every}. Nekaj dni pred prvo bremenitvijo vam pošljemo opomnik.`,
    startedPaid: (o) => `Naročnina na Mironium je sklenjena: paket »${o.plan}«, ${o.amount}. Naročnina se samodejno podaljšuje ${o.every}, naslednja bremenitev ${o.date}.`,
    trialSubject: "Preizkusno obdobje se kmalu izteče — Mironium",
    trial: (o) => `Preizkusno obdobje Mironium se izteče ${o.date}. Tega dne bo vaša kartica bremenjena za ${o.amount} za paket »${o.plan}«, nato se naročnina samodejno podaljšuje ${o.every}.\n\nČe ne želite nadaljevati, naročnino prekličite do ${o.date} in ne bo bremenjeno nič.`,
    cancel: "Naročnino lahko kadar koli prekličete: v aplikaciji »Račun → Naročnina → Upravljaj naročnino« ali s sporočilom na hello@mironium.com.",
    seller: "Plačilo sprejme Paddle.com Market Ltd kot prodajalec (Merchant of Record). Storitev zagotavlja SMART SOLUTIONS d.o.o., Kamnica 11B, 1262 Dol pri Ljubljani, Slovenija.",
    terms: "Splošni pogoji uporabe", refunds: "Vračilo kupnine", version: "različica", pathPrefix: "/sl",
  },
  en: {
    dateLocale: "en-GB",
    plans: { monthly: "Monthly", half_year: "Six months", annual: "Yearly" },
    every: { monthly: "every month", half_year: "every six months", annual: "every year" },
    startedSubject: "Your subscription has started — Mironium",
    startedTrial: (o) => `Your Mironium subscription has started: ${o.plan} plan, ${o.amount}.\n\nYour free trial runs until ${o.date}. Nothing is charged to your card before then. On ${o.date} you will be charged ${o.amount}, and the subscription then renews automatically ${o.every}. We will send you a reminder a few days before the first charge.`,
    startedPaid: (o) => `Your Mironium subscription has started: ${o.plan} plan, ${o.amount}. It renews automatically ${o.every}; the next charge is on ${o.date}.`,
    trialSubject: "Your free trial ends soon — Mironium",
    trial: (o) => `Your Mironium free trial ends on ${o.date}. On that day your card will be charged ${o.amount} for the ${o.plan} plan, and the subscription then renews automatically ${o.every}.\n\nIf you do not want to continue, cancel before ${o.date} and nothing will be charged.`,
    cancel: "You can cancel at any time: in the app («Account → Subscription → Manage subscription») or by emailing hello@mironium.com.",
    seller: "The payment is taken by Paddle.com Market Ltd as the reseller (Merchant of Record). The service is provided by SMART SOLUTIONS d.o.o., Kamnica 11B, 1262 Dol pri Ljubljani, Slovenia.",
    terms: "Terms of Use", refunds: "Refunds", version: "version", pathPrefix: "/en",
  },
};

function subscriptionEmailParts(locale, { plan, amountMinor, currency, date }) {
  const t = SUBSCRIPTION_EMAIL[locale] ?? SUBSCRIPTION_EMAIL.ru;
  const amount = new Intl.NumberFormat(t.dateLocale, { style: "currency", currency: currency || "EUR" }).format(amountMinor / 100);
  const when = date ? new Date(date).toLocaleDateString(t.dateLocale, { day: "numeric", month: "long", year: "numeric" }) : "";
  return { t, o: { plan: t.plans[plan] ?? plan, amount, every: t.every[plan] ?? "", date: when } };
}

const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paragraphsHtml = (text) => text.split("\n\n").map((p) => `<p>${escapeHtml(p)}</p>`).join("");

function sendSubscriptionEmail({ kind, email, t, subject, body, legalDocsVersion }) {
  const termsUrl = `${APP_BASE_URL}${t.pathPrefix}/terms`;
  const refundsUrl = `${APP_BASE_URL}${t.pathPrefix}/refunds`;
  const text = `${body}\n\n${t.cancel}\n\n${t.seller}\n\n${t.terms} (${t.version} ${legalDocsVersion}): ${termsUrl}\n${t.refunds}: ${refundsUrl}`;
  const html = `${paragraphsHtml(`${body}\n\n${t.cancel}\n\n${t.seller}`)}<p><a href="${termsUrl}">${escapeHtml(t.terms)}</a> (${t.version} ${escapeHtml(legalDocsVersion)}) · <a href="${refundsUrl}">${escapeHtml(t.refunds)}</a></p>`;
  return sendEmail({ kind, to: email, subject, text, html });
}

// Once, when the checkout that started the subscription is completed.
// trialEndsAt set → the subscription began with the free trial and that is
// the first charge's date; otherwise nextChargeAt is the next renewal.
export async function sendSubscriptionStartedEmail(email, { plan, amountMinor, currency, trialEndsAt = null, nextChargeAt = null, locale = "ru", legalDocsVersion = LEGAL_DOCS_VERSION }) {
  const { t, o } = subscriptionEmailParts(locale, { plan, amountMinor, currency, date: trialEndsAt ?? nextChargeAt });
  const body = trialEndsAt ? t.startedTrial(o) : t.startedPaid(o);
  await sendSubscriptionEmail({ kind: "subscription_started", email, t, subject: t.startedSubject, body, legalDocsVersion });
}

// Terms §6: at least 3 days before the free trial ends (scripts/entitlement-reminder-loop.mjs).
export async function sendTrialEndingEmail(email, { plan, amountMinor, currency, endsAt, locale = "ru", legalDocsVersion = LEGAL_DOCS_VERSION }) {
  const { t, o } = subscriptionEmailParts(locale, { plan, amountMinor, currency, date: endsAt });
  await sendSubscriptionEmail({ kind: "trial_ending", email, t, subject: t.trialSubject, body: t.trial(o), legalDocsVersion });
}
