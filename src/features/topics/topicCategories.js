const CATEGORY = {
  reading: "Чтение",
  math: "Математика",
  vocabulary: "Словарный запас",
  practice: "Практика",
  other: "Другое",
};

// Static id → category map. Catalog decks don't carry a category field of
// their own yet, so this mirrors what TopicCatalogScreen used to hardcode.
// New decks need an entry here or they fall into OTHER_CATEGORY.
export const CATALOG_CATEGORIES = {
  letter_writing:           CATEGORY.reading,
  propis:                   CATEGORY.reading,
  propis2:                  CATEGORY.reading,
  reading_dad_poems:        CATEGORY.reading,
  reading_dad_instructions: CATEGORY.reading,
  sentence_puzzle:          CATEGORY.reading,
  vowel_consonant_ru:       CATEGORY.reading,
  magnetic_alphabet:        CATEGORY.reading,
  learn_slovene:            CATEGORY.reading,
  word_problems:            CATEGORY.math,
  comparison:               CATEGORY.math,
  comparison_language_pilot: CATEGORY.math,
  math_houses:              CATEGORY.math,
  addition_subtraction:     CATEGORY.math,
  place_value:              CATEGORY.math,
  column_addition:          CATEGORY.math,
  emotions_v2:              CATEGORY.vocabulary,
  people_names:             CATEGORY.vocabulary,
  products_basic:           CATEGORY.vocabulary,
  clothes_basic:            CATEGORY.vocabulary,
  verbs_v2:                 CATEGORY.vocabulary,
  transport_photo:          CATEGORY.vocabulary,
  opposites:                CATEGORY.vocabulary,
  tools_functions:          CATEGORY.vocabulary,
  word_formation_soup:      CATEGORY.vocabulary,
  first_then:               CATEGORY.practice,
  shopping_list:            CATEGORY.practice,
  chat_with_mom:            CATEGORY.practice,
  my_people:                CATEGORY.practice,
  daily_orientation:        CATEGORY.practice,
  games:                    CATEGORY.practice,
};

// Same category as «Сравнение» — by reference, so the category value stays one stable string.
CATALOG_CATEGORIES.multiplication = CATALOG_CATEGORIES.comparison;

export const OTHER_CATEGORY = CATEGORY.other;
export const CATEGORY_ORDER = [CATEGORY.reading, CATEGORY.math, CATEGORY.vocabulary, CATEGORY.practice];

export function getTopicCategory(topicId) {
  return CATALOG_CATEGORIES[topicId] ?? OTHER_CATEGORY;
}

export const STATUS_BADGES = {
  beta:         { label: "БЕТА",  className: "topic-tile__badge--beta" },
  soon:         { label: "СКОРО", className: "topic-tile__badge--soon" },
  individual:   { label: "ЛИЧНАЯ", className: "topic-tile__badge--individual" },
  hidden:       { label: "СКРЫТА", className: "topic-tile__badge--hidden" },
  experimental: { label: "ЭКСП.", className: "topic-tile__badge--experimental" },
};

// Cover glyph + gradient per category — a consistent icon system standing in
// for per-topic cover art, which doesn't exist for most decks.
export const CATEGORY_STYLE = {
  [CATEGORY.reading]:    { icon: "reading",  cls: "topic-tile-row--lit" },
  [CATEGORY.math]:       { icon: "math",     cls: "topic-tile-row--math" },
  [CATEGORY.vocabulary]: { icon: "vocab",    cls: "topic-tile-row--voc" },
  [CATEGORY.practice]:    { icon: "practice", cls: "topic-tile-row--prac" },
  [OTHER_CATEGORY]:       { icon: "generic",  cls: "topic-tile-row--prac" },
};

// Labels are translated at render time; persisted/filter category values stay stable.
export const CATEGORY_LABEL_KEYS = {
  [CATEGORY.reading]: "topics.categoryReading",
  [CATEGORY.math]: "topics.categoryMath",
  [CATEGORY.vocabulary]: "topics.categoryVocabulary",
  [CATEGORY.practice]: "topics.categoryPractice",
  [CATEGORY.other]: "topics.categoryOther",
};
