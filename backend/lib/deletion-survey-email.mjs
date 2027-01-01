import { uiFallbackChain } from "../../shared/ui-languages.mjs";
export const DELETION_SURVEY_SUBJECT = "Можно один вопрос о Mironium?";
export const DELETION_SURVEY_PROMISE = "Обещаю: без вашего разрешения больше не пришлю вам ни одного письма.";
export const DELETION_SURVEY_ANSWERS = [
  "Не получилось разобраться, как пользоваться приложением.",
  "Не нашлось темы, ради которой я пришёл в приложение.",
  "Приложение работало с ошибками.",
  "В нужной теме не хватало функций или настроек.",
  "Не подошло содержание заданий и материалов.",
  "Хотелось просто посмотреть, что это за приложение.",
  "Нужные материалы для печати уже получены, аккаунт больше не нужен.",
  "Пока нет времени пользоваться приложением.",
  "Не хочется хранить свои данные или данные ребёнка в приложении.",
  "Другая причина.",
];

// Translations of the agreed Russian letter above; the order of the reasons
// is the same in every language, so a reply of "3" means the same.
const LETTER = {
  ru: {
    from: "Дмитрий из Mironium", subject: DELETION_SURVEY_SUBJECT, promise: DELETION_SURVEY_PROMISE, answers: DELETION_SURVEY_ANSWERS,
    hello: "Здравствуйте",
    quick: "Вы удалили аккаунт вскоре после регистрации в Mironium. Я создатель приложения, и мне очень важно понять, что побудило вас так быстро решить уйти.",
    later: "Вы удалили аккаунт в Mironium. Я создатель приложения, и мне очень важно понять, почему вы решили уйти.",
    request: "Буду очень признателен, если ответите на это письмо буквально одним предложением. Если удобнее, можно прислать только номер основной причины:",
    optional: "Если можете добавить пару слов к выбранному номеру — это особенно поможет.",
    thanks: "Спасибо за ваше время!", signature: "Дмитрий, создатель Mironium",
  },
  sl: {
    from: "Dmitry iz Mironiuma", subject: "Lahko eno vprašanje o Mironiumu?",
    promise: "Obljubim: brez vašega dovoljenja vam ne bom poslal nobenega sporočila več.",
    answers: [
      "Nisem ugotovil/-a, kako se aplikacija uporablja.",
      "Ni bilo teme, zaradi katere sem prišel/-la.",
      "Aplikacija je delovala z napakami.",
      "V temi, ki sem jo potreboval/-a, je manjkalo funkcij ali nastavitev.",
      "Vsebina nalog in gradiv mi ni ustrezala.",
      "Želel/-a sem samo pogledati, kakšna aplikacija je to.",
      "Gradiva za tiskanje že imam, računa ne potrebujem več.",
      "Trenutno nimam časa za uporabo aplikacije.",
      "Svojih ali otrokovih podatkov ne želim hraniti v aplikaciji.",
      "Drug razlog.",
    ],
    hello: "Pozdravljeni",
    quick: "Račun v Mironiumu ste izbrisali kmalu po registraciji. Sem avtor aplikacije in zelo pomembno mi je razumeti, zakaj ste se tako hitro odločili oditi.",
    later: "Izbrisali ste račun v Mironiumu. Sem avtor aplikacije in zelo pomembno mi je razumeti, zakaj ste se odločili oditi.",
    request: "Zelo vam bom hvaležen, če na to sporočilo odgovorite z enim samim stavkom. Če vam je lažje, pošljite samo številko glavnega razloga:",
    optional: "Če lahko izbrani številki dodate še nekaj besed, bo to še posebej pomagalo.",
    thanks: "Hvala za vaš čas!", signature: "Dmitry, avtor Mironiuma",
  },
  en: {
    from: "Dmitry from Mironium", subject: "May I ask one question about Mironium?",
    promise: "I promise: I will not send you another email without your permission.",
    answers: [
      "I could not work out how to use the app.",
      "The topic I came for was not there.",
      "The app did not work properly.",
      "The topic I needed lacked features or settings.",
      "The content of the tasks and materials did not suit us.",
      "I just wanted to see what the app is.",
      "I already have the printable materials and no longer need the account.",
      "I have no time to use the app right now.",
      "I do not want to keep my data or my child's data in the app.",
      "Another reason.",
    ],
    hello: "Hello",
    quick: "You deleted your account soon after signing up for Mironium. I made the app, and it matters a lot to me to understand what made you decide to leave so quickly.",
    later: "You deleted your Mironium account. I made the app, and it matters a lot to me to understand why you decided to leave.",
    request: "I would be very grateful for a reply of just one sentence. If it is easier, send only the number of the main reason:",
    optional: "A few words next to the number would help especially.",
    thanks: "Thank you for your time!", signature: "Dmitry, creator of Mironium",
  },
};

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function buildDeletionSurveyEmail(account, archivedAt, {
  from, language = "ru", replyTo = "dmaznichenko@gmail.com",
} = {}) {
  const lang = uiFallbackChain(language).find(code => LETTER[code]);
  const t = LETTER[lang];
  const { request, optional, thanks, signature, answers, promise } = t;
  const name = String(account.first_name ?? "").trim().replace(/\s+/g, " ");
  const validName = name.length > 0 && name.length <= 60 && /^[\p{L}\p{M} '\u2019-]+$/u.test(name)
    && !["test", "тест", "user", "admin", "пользователь"].includes(name.toLowerCase());
  const greeting = validName ? `${t.hello}, ${name}!` : `${t.hello}!`;
  const elapsed = Date.parse(archivedAt) - Date.parse(account.created_at);
  const quickly = Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 86400000;
  const intro = quickly ? t.quick : t.later;
  const text = [greeting, intro, request, answers.map((a, i) => `${i + 1}. ${a}`).join("\n"),
    optional, promise, thanks, signature].join("\n\n") + "\n";
  const p = value => `<p style="margin:0 0 20px">${escape(value)}</p>`;
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;color:#25332f;background:#fff;font:16px/1.6 Arial,Helvetica,sans-serif"><div style="max-width:600px;margin:auto">${p(greeting)}${p(intro)}${p(request)}<ol style="padding-left:26px">${answers.map(a => `<li style="margin-bottom:9px">${escape(a)}</li>`).join("")}</ol>${p(optional)}<p style="margin:0 0 20px"><strong>${escape(promise)}</strong></p>${p(thanks)}${p(signature)}</div></body></html>`;
  return { from: from ?? `${t.from} <hello@mironium.com>`, to: account.email, replyTo, subject: t.subject, text, html };
}
