// Stable paths also work for already downloaded reading decks.
export const READING_COVER = "media/reading_book.svg";
export const READING_MODES = {
  read_stories: "media/icons/reading_landscape.svg",
  verses: "media/icons/reading_quill.svg",
  story_quiz: "media/icons/reading_dialog.svg",
  story_forms: "media/icons/reading_endings.svg",
};

const tile = (paper, ink, shapes) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="26" fill="${paper}"/>
  <g stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>
</svg>`;

export const readingAssets = {
  [READING_COVER]: tile("#d8f3ec", "#155451", `
    <path d="M64 13v7M38 20l5 6m47-6-5 6M22 36l8 3m76-3-8 3" stroke="#ed912c" stroke-width="6"/>
    <circle cx="64" cy="48" r="20" fill="#ffbf3e" stroke="none"/>
    <path d="M13 50q25-4 51 9 26-13 51-9v52q-25-3-51 8-26-11-51-8Z" fill="#26b4a1"/>
    <path d="M64 54Q46 40 22 42v50q23-2 42 10 19-12 42-10V42Q82 40 64 54Z" fill="#fffdf3"/>
    <path d="M64 55v46"/>
    <path d="M34 59q10 0 19 5M34 73q10 0 19 5" stroke="#76afa2"/>
    <path d="M80 48v26l8-7 8 4V43Z" fill="#ed6047" stroke="none"/>`),
  [READING_MODES.read_stories]: tile("#deefff","#244d72", `
    <rect x="17" y="19" width="94" height="90" rx="14" fill="#99d7fa"/>
    <circle cx="84" cy="42" r="13" fill="#ffca48" stroke="#fff5c7" stroke-width="3"/>
    <path d="M20 71Q44 48 69 67T108 65V94Q108 106 96 106H32Q20 106 20 94Z" fill="#319b82" stroke="none"/>
    <path d="M20 88Q58 87 108 68V94Q108 106 96 106H32Q20 106 20 94Z" fill="#94d865" stroke="none"/>
    <path d="M52 78Q99 86 55 106H83Q110 82 56 76" fill="#fff3cd" stroke="none"/>
    <path d="M32 55h39v29H32Z" fill="#fff5d8"/>
    <path d="M25 57 51 32l27 25Z" fill="#ff7750"/>
    <path d="M46 83V69h10v14" fill="#244d72" stroke-width="3"/>`),
  [READING_MODES.verses]: tile("#eee6ff","#513779", `
    <rect x="19" y="30" width="68" height="80" rx="10" fill="#fffdf8"/>
    <path d="M32 48h16M32 61h11M32 94h17q5-7 11 0t13-2" stroke="#ae96d7" fill="none"/>
    <path d="M53 76C45 42 77 19 111 15Q112 31 106 46L91 53l10 1Q88 77 53 76Z" fill="#ac79eb"/>
    <path d="M55 72Q55 39 108 18Q82 40 55 72" fill="#e1c4ff" stroke="none"/>
    <path d="M44 85Q67 54 89 36" fill="none" stroke-width="6"/>
    <path d="M96 77q1 11 12 13-11 2-12 13-2-11-12-13 10-2 12-13Z" stroke="#f6ad27" fill="#ffc94e" stroke-width="3"/>`),
  [READING_MODES.story_quiz]: tile("#fff0d3","#754425", `
    <path d="M33 20h36q17 0 17 17v24q0 17-17 17H47L27 93V77Q14 74 14 61V38Q14 20 33 20Z" fill="#ffbf43"/>
    <path d="M38 41c1-14 25-14 23 0-1 8-12 7-12 15" fill="none" stroke-width="8"/>
    <circle cx="49" cy="67" r="4" fill="#754425" stroke="none"/>
    <path d="M76 54h23q15 0 15 15v16q0 10-11 14v13L85 100h-9q-15 0-15-15V69q0-15 15-15Z" fill="#1e9a80" stroke="#13574e"/>
    <path d="m75 77 9 9 16-18" fill="none" stroke="white" stroke-width="7"/>`),
  [READING_MODES.story_forms]: tile("#ffe4df","#733a40", `
    <rect x="10" y="31" width="108" height="67" rx="13" fill="#fffdf7"/>
    <path d="M74 31h31q13 0 13 13v41q0 13-13 13H74V80c0-6 10-3 10-15s-10-9-10-15Z" fill="#dd5146"/>
    <g fill="none" stroke-width="5">
      <path d="M19 54v22m12-22L20 65l11 11M52 54h14m-7 0v22"/>
      <ellipse cx="42" cy="65" rx="6" ry="11" stroke-width="5"/>
      <path d="M90 76l9-23 9 23m-14-7h10" stroke="#fff"/>
    </g>`),
};
