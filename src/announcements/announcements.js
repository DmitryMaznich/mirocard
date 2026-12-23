// Announcements: one-time messages to users (docs/announcements.md). An entry here + a deploy = the announcement is out.
// Each user sees it once: after «Понятно» it is never shown again on this account (on any device), or on this device when
// signed out. Shown on the home screen, never during a lesson. Newest first — the first due entry is shown, the next one
// on a later visit.
//
// {
//   id: "propis2-0-8-0",              // unique, never reused or changed: the «read» mark is kept under it
//   date: "2026-11-24",               // publication day: shown in «Что нового», which keeps the entry a year
//   title: { ru, sl, en },            // interface languages; missing ones fall back (language → English → Russian)
//   body: { ru: ["абзац", …], … },    // paragraphs
//   from: "2026-11-24",               // optional: not before this day
//   until: "2027-01-31",              // optional: not from this day on (keep it: an old news item should not greet a user months later)
//   topics: ["propis2"],              // optional: only to accounts that have one of these topics
//   accountsCreatedBefore: "2026-11-24", // optional: only to accounts made before this day (news of a change)
//   languages: ["ru"],                // optional: only to these interface languages
//   flags: ["announcements_preview"], // optional: only to accounts with this feature flag (admin panel «Объявления (тест)»):
//                                     // try it on your own account first, then remove the line and deploy again
//   match: async (ctx) => true,       // optional: any other rule (ctx: announcementHost's context)
// }
export const ANNOUNCEMENTS = [
  {
    // Subscription for new sign-ups from 1 January 2027; sign-up and built-in topics stay free (owner, 2026-12-23)
    id: "subscription-new-accounts-2027",
    date: "2026-12-23",
    until: "2027-02-28",
    title: {
      ru: "С 1 января — подписка для новых пользователей",
      sl: "Od 1. januarja — naročnina za nove uporabnike",
      en: "From 1 January: a subscription for new users",
    },
    body: {
      ru: [
        "С 1 января 2027 года у тех, кто только регистрируется в Mironium, основные темы — счёт, письмо, чтение, речь и другие — будут открываться по подписке: 9,90 € в месяц, 49,90 € за полгода или 89,90 € в год, первые 15 дней бесплатно.",
        "Регистрация остаётся бесплатной. Встроенные темы, которые есть в приложении сразу, — «Сегодня», «Мои люди», «Игры» и другие — остаются бесплатными для всех.",
        "Подписка нужна, чтобы мы могли дальше развивать приложение и выпускать новые темы. Спасибо, что вы с нами!",
      ],
      sl: [
        "Od 1. januarja 2027 bodo novi uporabniki Mironiuma glavne teme — štetje, pisanje, branje, govor in druge — odpirali z naročnino: 9,90 € na mesec, 49,90 € za pol leta ali 89,90 € na leto, prvih 15 dni brezplačno.",
        "Registracija ostaja brezplačna. Vgrajene teme, ki so v aplikaciji takoj, — Danes, Moji ljudje, Igre in druge — ostajajo brezplačne za vse.",
        "Naročnina nam omogoča, da aplikacijo razvijamo naprej in izdajamo nove teme. Hvala, da ste z nami!",
      ],
      en: [
        "From 1 January 2027, people who sign up to Mironium will open the main topics — counting, writing, reading, speech and more — with a subscription: €9.90 a month, €49.90 for six months or €89.90 a year, the first 15 days free.",
        "Signing up stays free. The built-in topics that come with the app — Today, My people, Games and others — stay free for everyone.",
        "The subscription lets us keep developing the app and releasing new topics. Thank you for being with us!",
      ],
    },
  },
  {
    // «Листы по математике» to those who have «Прописи» and not this topic yet (owner, 2026-12-08)
    id: "math-tests-new-topic",
    date: "2026-12-08",
    topics: ["propis2"],
    until: "2027-02-28",
    match: (ctx) => !ctx.ownedTopicIds.includes("math_tests") && !ctx.installedTopicIds.includes("math_tests"),
    title: {
      ru: "Новая тема: «Листы по математике»",
      sl: "Nova tema: matematični listi",
      en: "New topic: Math Worksheets",
    },
    body: {
      ru: [
        "Соберите лист с примерами из готовых блоков: плюс и минус, сравнение, столбик, состав числа — или задайте свой пример. Числа подбираются сами, цифры стоят по клеткам, как в школьной тетради.",
        "Лист можно распечатать (PDF, ответы для взрослого — по желанию) или дать ребёнку решить на экране: цифровая клавиатура, проверка сразу, после блока или в конце, видео в конце — по вашему пин-коду.",
        "Есть готовые листы: «Каждый день», разминки, столбик до 100 и до 1000, итоговые.",
        "Как добавить: на главном экране, в «Моих темах», плитка «Добавить тему» → «Листы по математике».",
      ],
      sl: [
        "Sestavite list z računi iz pripravljenih blokov: seštevanje in odštevanje, primerjanje, pisno računanje, sestava števila — ali vpišite svoj primer. Števila se izberejo sama, števke stojijo v kvadratkih kot v šolskem zvezku.",
        "List lahko natisnete (PDF, po želji z rešitvami za odraslega) ali ga otrok reši na zaslonu: številska tipkovnica, preverjanje takoj, po bloku ali na koncu, video na koncu — z vašo kodo PIN.",
        "Na voljo so pripravljeni listi: vsakodnevni, ogrevanja, pisno računanje do 100 in do 1000, preverjanja.",
        "Kako jo dodati: na začetnem zaslonu, v vaših temah, ploščica za dodajanje teme → matematični listi.",
      ],
      en: [
        "Build a sheet of sums from ready blocks: plus and minus, comparing, column sums, number bonds — or type your own example. The numbers are picked for you, each digit sits in its own cell as in a school exercise book.",
        "Print the sheet (PDF, with answers for the adult if you like) or let the child solve it on the screen: a number keypad, checking at once, after each block or at the end, and a video at the end — behind your PIN.",
        "There are ready sheets too: daily sheets, warm-ups, column sums to 100 and to 1000, final tests.",
        "To add it: on the home screen, in your topics, tap the add-topic tile → Math Worksheets.",
      ],
    },
  },
  {
    id: "propis2-0-8-0",
    date: "2026-11-24",
    topics: ["propis2"],
    accountsCreatedBefore: "2026-11-24",
    until: "2027-01-31",
    title: {
      ru: "«Прописи» обновились",
      sl: "Zvezki za pisanje so posodobljeni",
      en: "The Copybook has been updated",
    },
    body: {
      ru: [
        "В одной теме теперь русский, болгарский, казахский, английский и словенский.",
        "Добавьте нужные вам языки кнопкой «＋» на экране тетрадей — тема будет показывать только их: ваши тетради, готовые тетради и карточки.",
        "Создавая новую тетрадь, выберите рядом с кнопкой «Новая тетрадь» язык, на котором ребёнок будет писать.",
        "Тетради других языков никуда не делись: они собраны под «Другие».",
        "Русские прописные буквы доработаны, у каждой буквы можно выбрать отдельные элементы для письма. Старые тетради открываются уже с новым начертанием — если вы допечатываете страницы к распечатанной раньше тетради, лучше перепечатать её целиком.",
      ],
      sl: [
        "V eni temi so zdaj ruščina, bolgarščina, kazaščina, angleščina in slovenščina.",
        "Na zaslonu zvezkov z gumbom »＋« dodajte jezike, ki jih potrebujete — tema bo prikazovala samo njih: vaše zvezke, pripravljene zvezke in kartice.",
        "Ko ustvarjate nov zvezek, ob gumbu za nov zvezek izberite jezik, v katerem bo otrok pisal.",
        "Zvezki v drugih jezikih niso izginili: zbrani so pod »Другие« (drugi).",
        "Ruske pisane črke so izboljšane, pri vsaki črki lahko izberete posamezne elemente za pisanje. Stari zvezki se že odprejo z novo obliko črk — če tiskate dodatne strani k prej natisnjenemu zvezku, ga raje natisnite v celoti znova.",
      ],
      en: [
        "One topic now holds Russian, Bulgarian, Kazakh, English and Slovenian.",
        "Add the languages you need with the «＋» button on the notebooks screen — the topic will show only those: your notebooks, ready notebooks and cards.",
        "When you create a new notebook, pick the language the child will write in next to the new notebook button.",
        "Notebooks in other languages are still there, under «Другие» (other).",
        "The Russian cursive letters have been refined: you can now pick separate elements of a letter to write. Old notebooks open with the new letter shapes — if you print extra pages for a notebook printed earlier, it is better to reprint the whole notebook.",
      ],
    },
  },
];
