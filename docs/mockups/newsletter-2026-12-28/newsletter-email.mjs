// The letter template: plain text with four simple marks in, a finished letter out.
//   пустая строка — новый абзац      **важное** — жирный
//   - пункт — список                 [Надпись](https://…) отдельной строкой — кнопка
//   ![описание](https://…) отдельной строкой — картинка
// {имя} becomes the reader's first name; without a name «, {имя}» disappears.
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const FONT = "Nunito,'Segoe UI',Arial,Helvetica,sans-serif";
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
export const fillName = (s, name) => (name ? s.replaceAll("{имя}", name) : s.replace(/,?\s*\{имя\}/g, ""));

export function buildNewsletter({ subject, preview = "", body, name = "", images = {}, logo, unsubscribeUrl = "#" }) {
  const url = (u) => images[u] ?? u;
  const blocks = fillName(body, name).trim().split(/\n\s*\n/);
  const html = blocks.map((b) => {
    let m;
    if ((m = b.match(/^!\[(.*?)\]\((.+?)\)$/)))
      return `<p style="margin:0 0 22px"><img src="${esc(url(m[2]))}" alt="${esc(m[1])}" width="520" style="display:block;width:100%;max-width:520px;height:auto;border-radius:14px"></p>`;
    if ((m = b.match(/^\[(.+?)\]\((.+?)\)$/)))
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 28px"><tr><td style="background:#2a6b60;border-radius:12px"><a href="${esc(m[2])}" style="display:inline-block;padding:15px 28px;font:700 17px/1.2 ${FONT};color:#ffffff;text-decoration:none">${esc(m[1])}</a></td></tr></table>`;
    if (/^- /.test(b))
      return `<ul style="margin:0 0 20px;padding-left:22px">${b.split("\n").map((l) => `<li style="margin:0 0 8px">${inline(l.replace(/^- /, ""))}</li>`).join("")}</ul>`;
    return `<p style="margin:0 0 20px">${inline(b)}</p>`;
  }).join("\n");
  const why = "Вы получили это письмо, потому что согласились на новости Mironium. Пишем не чаще пары раз в месяц.";
  const firm = "SMART SOLUTIONS d.o.o., Kamnica 11B, 1262 Dol pri Ljubljani, Slovenija";
  return {
    subject: fillName(subject, name),
    html: `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(fillName(subject, name))}</title></head>
<body style="margin:0;padding:0;background:#f7f1e7"><div style="display:none;max-height:0;overflow:hidden">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f1e7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:584px">
<tr><td style="padding:4px 20px 18px"><img src="${esc(logo)}" alt="Mironium" width="150" style="display:block;width:150px;height:auto"></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:32px 28px 14px;font:400 17px/1.6 ${FONT};color:#263131">
${html}
</td></tr>
<tr><td style="padding:20px;font:400 13px/1.6 ${FONT};color:#4f625f">${why}<br><a href="${esc(unsubscribeUrl)}" style="color:#2a6b60">Отписаться одним нажатием</a><br>${firm}</td></tr>
</table></td></tr></table></body></html>`,
    text: `${blocks.map((b) => b.replace(/^!\[(.*?)\]\(.+?\)$/, "").replace(/^\[(.+?)\]\((.+?)\)$/, "$1: $2").replace(/\*\*/g, "")).filter(Boolean).join("\n\n")}\n\n—\n${why}\nОтписаться: ${unsubscribeUrl}\n${firm}\n`,
  };
}
