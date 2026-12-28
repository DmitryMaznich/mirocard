// The letter template: plain text with four simple marks in, a finished letter out.
//   blank line — new paragraph       **важное** — bold
//   - пункт — list                   [Надпись](https://…) on its own line — button
//   ![описание](https://…) on its own line — picture (only from our own site)
// {имя} becomes the reader's first name; without a name «, {имя}» disappears.
// Every style is a style="" attribute: mail clients drop <style>, and the admin page's CSP allows only attributes.
import { escapeHtml as esc } from "./html.mjs";

const FONT = "Nunito,'Segoe UI',Arial,Helvetica,sans-serif";
const IMAGE = /^!\[([^\]]*)\]\((\S+)\)$/;
const BUTTON = /^\[([^\]]+)\]\((\S+)\)$/;
const IMAGE_HOSTS = ["app.mironium.com", "mironium.com", "www.mironium.com"];
const WHY = "Вы получили это письмо, потому что согласились на новости Mironium. Пишем не чаще пары раз в месяц.";
const FIRM = "SMART SOLUTIONS d.o.o., Словения";

const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
const toBlocks = (body) => String(body).replace(/\r\n/g, "\n").trim().split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

export function readerName(firstName) {
  const name = String(firstName ?? "").trim().replace(/\s+/g, " ");
  const ok = name.length > 1 && name.length <= 40 && /^[\p{L}\p{M} '\u2019-]+$/u.test(name)
    && !["test", "тест", "user", "admin", "пользователь"].includes(name.toLowerCase());
  return ok ? name : "";
}
export function fillName(text, name) {
  if (name) return text.replaceAll("{имя}", () => name);
  const bare = text.replace(/,\s*\{имя\}/g, "").replace(/\{имя\},?\s*/g, "");
  return bare === text ? text : bare.charAt(0).toUpperCase() + bare.slice(1);
}

const urlOf = (s) => { try { return new URL(s); } catch { return null; } };

// What would go out broken, in the owner's words. Empty list — the letter can be sent.
export function newsletterProblems({ subject, body }) {
  const problems = [];
  if (!String(subject ?? "").trim()) problems.push("Нет темы письма.");
  if (!String(body ?? "").trim()) problems.push("Нет текста письма.");
  for (const block of toBlocks(body ?? "")) {
    const image = block.match(IMAGE), button = block.match(BUTTON);
    if (image) {
      const u = urlOf(image[2]);
      if (u?.protocol !== "https:" || !IMAGE_HOSTS.includes(u.hostname)) problems.push(`Картинка «${image[1] || image[2]}»: нужна ссылка на app.mironium.com или mironium.com.`);
    } else if (button) {
      if (urlOf(button[2])?.protocol !== "https:") problems.push(`Кнопка «${button[1]}»: ссылка должна начинаться с https://`);
    } else if (/\]\(/.test(block)) problems.push("Кнопка или картинка должна стоять отдельной строкой, с пустыми строками до и после.");
  }
  if (/\[[^\]]*\](?!\()/.test(`${subject}\n${body}`)) problems.push("Остались незаполненные места в квадратных скобках.");
  if (/\{(?!имя\})[^}]*\}/.test(`${subject}${body}`)) problems.push("В фигурных скобках можно писать только {имя}.");
  return [...new Set(problems)];
}

export function buildNewsletterEmail({ subject, preview = "", body, name = "", unsubscribeUrl, assetBase }) {
  const title = fillName(String(subject), name).replace(/\s+/g, " ").trim();
  const blocks = toBlocks(fillName(String(body), name));
  const html = blocks.map((b) => {
    const image = b.match(IMAGE);
    if (image) return `<p style="margin:0 0 22px"><img src="${esc(image[2])}" alt="${esc(image[1])}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border-radius:14px"></p>`;
    const button = b.match(BUTTON);
    if (button) return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 28px"><tr><td style="background:#2a6b60;border-radius:12px"><a href="${esc(button[2])}" style="display:inline-block;padding:15px 28px;font:700 17px/1.2 ${FONT};color:#ffffff;text-decoration:none">${esc(button[1])}</a></td></tr></table>`;
    if (b.split("\n").every((l) => l.startsWith("- ")))
      return `<ul style="margin:0 0 20px;padding-left:22px">${b.split("\n").map((l) => `<li style="margin:0 0 8px">${inline(l.slice(2))}</li>`).join("")}</ul>`;
    return `<p style="margin:0 0 20px">${inline(b)}</p>`;
  }).join("\n");
  const text = blocks.map((b) => {
    if (IMAGE.test(b)) return "";
    const button = b.match(BUTTON);
    return button ? `${button[1]}: ${button[2]}` : b.replace(/\*\*/g, "");
  }).filter(Boolean).join("\n\n");
  return {
    subject: title,
    text: `${text}\n\n--\n${WHY}\nОтписаться: ${unsubscribeUrl}\n${FIRM}\n`,
    html: `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f1e7"><div style="display:none;max-height:0;overflow:hidden">${esc(fillName(String(preview), name))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f1e7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:584px">
<tr><td style="padding:4px 20px 18px"><img src="${esc(assetBase)}/email/logo.png" alt="Mironium" width="150" style="display:block;width:150px;height:auto;font:700 22px ${FONT};color:#1c3634"></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:32px 28px 14px;font:400 17px/1.6 ${FONT};color:#263131">
${html}
</td></tr>
<tr><td style="padding:20px;font:400 13px/1.6 ${FONT};color:#4f625f">${WHY}<br><a href="${esc(unsubscribeUrl)}" style="color:#2a6b60">Отписаться</a><br>${FIRM}</td></tr>
</table></td></tr></table></body></html>`,
  };
}
