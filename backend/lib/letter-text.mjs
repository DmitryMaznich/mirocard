// Finds and reads the text of a letter from imapflow's bodyStructure.

function* parts(node) {
  if (!node) return;
  if (node.childNodes?.length) for (const child of node.childNodes) yield* parts(child);
  else yield node;
}

const isAttachment = (node) => node.disposition === "attachment" || !/^(text|multipart)\//.test(node.type ?? "");

// → { part, type } | null; plain text is preferred to HTML.
export function findTextPart(structure) {
  const texts = [...parts(structure)].filter((n) => !isAttachment(n) && ["text/plain", "text/html"].includes(n.type));
  const found = texts.find((n) => n.type === "text/plain") ?? texts[0];
  // A letter that isn't multipart has no part number; its body is "1".
  return found ? { part: found.part ?? "1", type: found.type } : null;
}

export function listAttachments(structure) {
  return [...parts(structure)].filter(isAttachment)
    .map((n) => n.dispositionParameters?.filename || n.parameters?.name || n.type || "файл");
}

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»", mdash: "—", ndash: "–", hellip: "…" };

function decodeEntity(match, code) {
  if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? match;
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
}

function htmlToText(html) {
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .replace(/<blockquote\b[\s\S]*$/i, "") // the quoted history
    .replace(/<br\b[^>]*>|<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, decodeEntity);
}

export function toPlainText(raw, type) {
  const lines = (type === "text/html" ? htmlToText(raw) : raw).replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim());
  // Drop the quoted history under the answer, but never the whole letter.
  let end = lines.length;
  while (end > 0 && (lines[end - 1] === "" || lines[end - 1].startsWith(">"))) end -= 1;
  return (end > 0 ? lines.slice(0, end) : lines).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
