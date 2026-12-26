// Static story illustrations. Coordinates are shared across frames so the
// reader can compare two states without the room or the camera moving.
import { createElement, Children } from "react";
const red = "#d95043",
  gold = "#f5b73f",
  blue = "#467ba4",
  teal = "#459b90",
  green = "#71a457",
  pink = "#d67a93",
  skin = "#ffcd9d",
  ink = "#313d52",
  hair = "#694132",
  wood = "#bf8053",
  white = "#fffdf2",
  water = "#68c5ea",
  grey = "#9eabb2";
const box = (x, y, width, height, fill, rx = 5) =>
  createElement("rect", { x, y, width, height, fill, rx });
const oval = (cx, cy, rx, ry, fill) =>
  createElement("ellipse", { cx, cy, rx, ry, fill });
const dot = (x, y, r, c) => oval(x, y, r, r, c);
const line = (d, stroke, strokeWidth = 4) =>
  createElement("path", { d, stroke, strokeWidth, fill: "none" });
const shape = (d, fill) => createElement("path", { d, fill });
const group = (...items) => createElement("g", null, Children.toArray(items));
const at = (x, y, art, scale = 1, angle = 0) =>
  createElement(
    "g",
    { transform: `translate(${x} ${y}) rotate(${angle}) scale(${scale})` },
    art,
  );
const repeat = (n, fn) => group(...Array.from({ length: n }, (_, i) => fn(i)));
const sun = group(
  dot(409, 56, 31, gold),
  oval(88, 46, 54, 13, white),
  dot(88, 36, 21, white),
);
const park = group(
  box(0, 0, 480, 320, "#d7eff3"),
  sun,
  box(0, 205, 480, 120, "#add492"),
  box(0, 242, 480, 55, "#eed5a9"),
);
const table = group(
  box(41, 210, 398, 110, "#dfa977"),
  box(41, 225, 398, 14, wood),
);
const sofa = group(
  box(80, 127, 320, 131, teal, 31),
  box(98, 135, 284, 82, "#a1cebc", 24),
  box(99, 201, 282, 30, "#c2dfce", 14),
  ...[67, 355].map((x) => box(x, 174, 58, 86, "#72b3a5", 20)),
);
const heart = shape(
  "M0 17 Q-35 -6 -15 -15 Q-6 -19 0 -9 Q7 -19 15 -15 Q35 -6 0 17",
  red,
);
function speech(x, y, art, flip = false) {
  return at(
    x,
    y,
    group(
      oval(0, 0, 49, 32, white),
      shape(flip ? "M24 19 L55 40 L37 9" : "M-24 19 L-55 40 L-37 9", white),
      art,
    ),
  );
}
const yes = line("M-16 0 L-5 12 L17 -13", green, 7);
const people = {
  anya: [gold, true],
  olya: [pink, true],
  alina: [teal, true],
  vova: [blue],
  petya: [teal],
  friend: [gold],
  mom: [pink, true, 1.26],
  dad: [teal, false, 1.28],
  gran: ["#9575a8", true, 1.22],
};
// Hands are specified in scene coordinates, including when a person sits.
function person(
  name,
  x,
  {
    hands = [],
    sit = false,
    sad = false,
    walk = false,
    look = 1,
    y = 281,
    lean = 0,
    size = 1,
    boots = false,
  } = {},
) {
  const [shirt, long, h = 1] = people[name],
    s = h * size,
    top = y - (sit ? 136 : 164) * s,
    face = x + lean,
    locks = name === "gran" ? grey : hair;
  const arm = (side, target) => {
    const [tx, ty] = target || [x + side * 48 * s, top + 99 * s];
    return group(
      line(
        `M${x + lean * 0.6 + side * 23 * s} ${top + 54 * s} L${tx} ${ty}`,
        shirt,
        18 * s,
      ),
      dot(tx, ty, s * 11, skin),
    );
  };
  const leg = (side) => {
    const foot = x + side * (walk ? 34 : 18) * s;
    return group(
      line(
        `M${x + side * 16 * s} ${top + (sit ? 82 : 99) * s} L${foot} ${y - 7 * s}`,
        ink,
        22 * s,
      ),
      boots && box(foot - 13 * s, y - 35 * s, 26 * s, 38 * s, gold),
      oval(foot + look * 4 * s, y, 18 * s, 8 * s, boots ? gold : red),
    );
  };
  return group(
    leg(-1),
    leg(1),
    line(
      `M${x} ${top + (sit ? 72 : 87) * s} L${x + lean * 0.65} ${top + 57 * s}`,
      shirt,
      69 * s,
    ),
    at(
      face,
      top,
      group(
        long && dot(-look * 35, -20, 20, locks),
        dot(0, -3, 43, locks),
        dot(0, 4, 38, skin),
        shape(
          "M-41 0 Q-44 -48 1 -44 Q42 -41 41 2 Q12 -6 4 -20 Q-14 -3 -41 0",
          locks,
        ),
        long && dot(-look * 30, -27, 6, red),
        ...[-13, 13].map((i) => dot(i + look * 6, 7, 3.8, ink)),
        oval(-look * 22, 16, 7, 4, "#ed9681"),
        at(
          look * 6,
          23,
          line(sad ? "M-8 3 Q0 -5 8 3" : "M-8 -2 Q0 6 8 -2", hair, 3),
        ),
        name === "gran" &&
          group(
            ...[-13, 13].map((i) =>
              at(
                i + look * 6,
                7,
                line("M-12 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0", ink, 2),
              ),
            ),
          ),
      ),
      s,
    ),
    arm(-1, hands[0]),
    arm(1, hands[1]),
  );
}
const ball = group(
  dot(0, 0, 32, red),
  line("M-29 -11 Q0 5 29 -11 M-20 -23 Q5 0 -16 25", white, 6),
  dot(14, -17, 5, "#ffb895"),
);
const book = group(
  box(-28, -35, 56, 70, red),
  box(-22, -32, 47, 5, white),
  dot(3, 3, 13, gold),
);
const openBook = group(
  box(-62, -29, 124, 62, red),
  box(-58, -31, 56, 58, white),
  box(2, -31, 56, 58, white),
  dot(-31, -12, 10, gold),
  shape("M-54 21 L-32 -1 L-8 21", green),
  box(27, 0, 6, 21, wood),
  dot(30, -7, 15, teal),
);
const tap = group(
  line("M447 188 V57 H362 Q343 57 343 78", grey, 17),
  box(326, 75, 34, 10, ink),
  box(421, 30, 48, 10, teal),
);
const stream = line("M343 85 V192", water, 10);
const drops = repeat(3, (i) =>
  at(i * 17 - 17, (i % 2) * 13, shape("M0 -10 Q-11 7 0 8 Q11 7 0 -10", water)),
);
const glass = (full) =>
  group(
    box(-21, -32, 42, 64, white),
    box(-17, full ? -12 : -28, 34, full ? 40 : 56, full ? water : "#dae9eb"),
    box(-14, -24, 5, 42, white),
  );
const towel = group(
  box(-36, -30, 72, 65, "#bde6e1"),
  box(-35, 18, 70, 7, teal),
);
const puddle = group(
  oval(0, 0, 77, 18, water),
  oval(-27, 8, 42, 14, water),
  oval(21, -4, 26, 3, white),
);
const cat = (sleep = false) =>
  group(
    line("M22 10 Q68 16 53 -15", wood, 10),
    oval(7, 5, 36, 23, wood),
    shape("M-51 -21 L-52 -49 L-30 -37 L-9 -49 L-7 -21", wood),
    dot(-29, -20, 24, wood),
    ...[-38, -20].map((x) =>
      sleep ? at(x, -21, line("M-5 0 q5 6 10 0", ink, 2)) : dot(x, -21, 3, ink),
    ),
    oval(-29, -11, 7, 5, white),
    dot(-29, -14, 3, ink),
  );
const cube = (c) =>
  group(box(-18, -18, 36, 36, c), box(-13, -13, 26, 26, "#ffffff3b"));
const pencil = (c = gold, broken = false) =>
  group(
    box(-52, -6, 99, 12, c),
    box(37, -6, 10, 12, pink),
    !broken && group(shape("M-52 -6L-69 0L-52 6", wood), dot(-68, 0, 3, ink)),
  );
const flower = group(
  line("M0 0V-57", green, 6),
  oval(13, -22, 15, 7, green),
  repeat(6, (i) => at(0, -56, dot(0, -15, 11, red), 1, i * 60)),
  dot(0, -56, 10, gold),
);
const pot = group(box(-30, 0, 60, 43, wood), box(-35, -5, 70, 13, "#dc815a"));
const can = (full) =>
  group(
    line("M-28 15 Q-70 -12 -27 -22 M25 8L61 -23", teal, 13),
    box(-32, -29, 64, 56, teal),
    box(-24, -21, 48, 40, white),
    full && box(-24, -14, 48, 33, water),
  );
const cookie = group(
  dot(0, 0, 18, "#d89148"),
  dot(-7, -6, 3, hair),
  dot(6, 0, 4, hair),
  dot(-4, 8, 3, hair),
);
const bag = group(
  line("M-17 0Q0 -79 17 0", wood, 6),
  dot(-15, -4, 13, red),
  oval(16, -12, 10, 24, green),
  box(-33, 0, 66, 61, "#f3bb64"),
  at(0, 30, heart, 0.6),
);
const boot = group(
  box(-20, -59, 40, 60, gold),
  box(-20, -21, 61, 24, gold, 10),
  box(-20, 0, 62, 7, ink),
);
const swings = group(
  line("M342 213 L365 40 H444 L465 213", wood, 10),
  line("M383 40V157 M427 40V157", ink, 3),
  box(375, 152, 61, 13, red),
);
const shelf = group(
  box(23, 55, 120, 200, wood),
  box(32, 64, 102, 182, hair),
  box(27, 160, 112, 10, wood),
  ...[teal, blue, gold].map((c, i) =>
    box(36 + i * 19, 89 + i * 7, 18, 71 - i * 7, c),
  ),
);
const doll = (coat) =>
  group(
    line("M-10 33V59 M10 33V59", skin, 11),
    line("M-30 22L0 6L30 22", coat ? pink : skin, 11),
    box(-19, 0, 38, 44, coat ? pink : blue),
    dot(0, -19, 25, hair),
    dot(0, -14, 21, skin),
    dot(-8, -14, 2, ink),
    dot(8, -14, 2, ink),
    shape("M-24 -51L24 -30V-51L-24 -30", gold),
    dot(0, -40, 6, gold),
  );

// One entry per sentence, in deck order. The frame number is zero-based.
const scenes = {
  micro_book(i) {
    const seated = i > 0 && i < 4;
    return group(
      shelf,
      at(192, 49, sofa, 0.69),
      person("anya", seated ? 354 : 201, {
        sit: seated,
        look: -1,
        y: seated ? 261 : 281,
        hands: seated
          ? [
              [320, 194],
              [384, 193],
            ]
          : [
              [125, 137],
              [176, 154],
            ],
      }),
      [
        at(157, 145, book),
        at(352, 197, book),
        at(353, 191, openBook, 0.88),
        at(353, 205, book, 0.95, 90),
        at(119, 130, book, 0.81),
      ][i],
    );
  },
  micro_hands(i) {
    return group(
      tap,
      box(196, 209, 279, 52, white, 25),
      i === 0 && stream,
      person("olya", i === 0 ? 267 : 191, {
        hands:
          i === 0
            ? [
                [329, 169],
                [351, 156],
              ]
            : i === 4
              ? [
                  [104, 139],
                  [277, 139],
                ]
              : [
                  [242, 171],
                  [305, 168],
                ],
      }),
      i < 2 && at(80, 143, towel),
      i < 3 && at(i ? 273 : 335, 192, drops),
      i === 2 && at(310, 167, towel),
      i === 3 && at(273, 171, towel, 1.1, -15),
      i === 4 &&
        group(
          at(80, 231, towel),
          at(101, 107, yes, 0.7),
          at(279, 107, yes, 0.7),
        ),
    );
  },
  micro_red_pencil(i) {
    return group(
      sofa,
      person("anya", 230, {
        sit: true,
        hands:
          i === 2
            ? [null, [323, 203]]
            : [
                [198, 212],
                [279, 215],
              ],
      }),
      i > 0 &&
        at(
          [0, 386, 350, 253, 253][i],
          [0, 255, 252, 205, 214][i],
          cat(i === 4),
          0.9,
          i === 3 ? -19 : 0,
        ),
    );
  },
  micro_ball(i) {
    const grab = i === 2;
    return group(
      box(305, 85, 18, 180, wood),
      box(402, 163, 18, 102, wood),
      box(294, 150, 136, 18, wood),
      person("vova", grab ? 175 : 123, {
        lean: grab ? 66 : 0,
        sit: grab,
        hands: [
          null,
          [
            [204, 171],
            [196, 222],
            [264, 231],
            [209, 130],
          ][i],
        ],
      }),
      at(
        ...[
          [229, 200],
          [363, 233],
          [275, 233],
          [235, 97],
        ][i],
        ball,
      ),
    );
  },
  micro_tower(i) {
    const positions = [
      [
        [300, 254],
        [300, 217],
        [300, 180],
        [300, 143],
      ],
      [
        [300, 254],
        [328, 215],
        [359, 186],
        [392, 152],
      ],
      [
        [208, 271],
        [267, 245],
        [342, 278],
        [418, 259],
      ],
      [
        [199, 224],
        [236, 224],
        [199, 261],
        [236, 261],
      ],
      [
        [277, 254],
        [314, 254],
        [296, 217],
        [296, 180],
      ],
    ][i];
    return group(
      person("petya", i === 0 || i === 4 ? 189 : 131, {
        sit: true,
        sad: i === 1,
        hands: [
          null,
          [
            [273, 148],
            [218, 176],
            [207, 223],
            [186, 223],
            [268, 185],
          ][i],
        ],
      }),
      repeat(4, (j) =>
        at(
          ...positions[j],
          cube([red, blue, gold, teal][j]),
          1,
          i === 1 ? j * 23 : 0,
        ),
      ),
    );
  },
  micro_water(i) {
    return group(
      person("anya", i === 2 ? 199 : 166, {
        hands: [
          null,
          [
            [213, 141],
            [246, 183],
            [281, 202],
            [216, 172],
          ][i],
        ],
      }),
      table,
      (i === 1 || i === 2) && at(299, 218, puddle, i === 1 ? 1 : 0.6),
      at(
        ...[
          [208, 138],
          [258, 193],
          [402, 180],
          [402, 180],
        ][i],
        glass(!i),
        1,
        [-50, 90, 0, 0][i],
      ),
      i === 2 && at(275, 217, towel, 0.7),
      i === 3 && at(327, 180, yes),
    );
  },
  micro_pencil(i) {
    return group(
      person("petya", 161, {
        sad: i === 1,
        hands: [
          i === 2 ? [145, 196] : null,
          [i === 0 || i === 4 ? 251 : 219, 184],
        ],
      }),
      table,
      box(245, 165, 164, 132, white),
      line("M276 274V221L327 183L376 221", blue),
      i === 4 && line("M376 221V274H276 M316 274V244H339V274", blue),
      at(
        i === 0 || i === 4 ? 273 : 244,
        171,
        pencil(gold, i === 1 || i === 2),
        1,
        i === 0 || i === 4 ? -132 : -40,
      ),
      i === 1 && dot(178, 224, 6, ink),
      (i === 2 || i === 3) &&
        at(
          i === 2 ? 158 : 196,
          212,
          group(
            box(-20, -14, 40, 28, teal),
            box(-12, -10, 25, 10, grey),
            dot(13, 6, 6, ink),
          ),
        ),
    );
  },
  micro_boots(i) {
    return group(
      i < 2 && park,
      i === 1 && oval(235, 286, 97, 17, hair),
      i === 2 && group(tap, stream),
      i === 4 && box(215, 266, 239, 21, wood),
      person("vova", i === 1 ? 201 : i >= 2 ? 194 : 115, {
        walk: i < 2,
        boots: i < 2,
        hands: [null, i === 2 ? [294, 183] : i === 4 ? [248, 219] : null],
      }),
      i === 1 && group(dot(240, 270, 11, hair), dot(225, 259, 6, hair)),
      i >= 2 && group(at(280, 259, boot, 1.35), at(376, 259, boot, 1.35)),
      i === 2 && group(at(345, 211, drops), dot(271, 249, 9, hair)),
      i === 3 && at(339, 133, yes),
    );
  },
  micro_puddle(i) {
    return group(
      park,
      swings,
      i > 0 && at(260, 267, puddle, 1.15),
      person("vova", [67, 87, 115, 255][i], {
        walk: i !== 2,
        y: i === 3 ? 224 : 284,
      }),
    );
  },
  micro_watering(i) {
    return group(
      i === 2 && group(tap, stream),
      at(388, 249, pot),
      at(388, 249, flower, 0.8),
      person("anya", i === 2 ? 212 : i === 3 ? 178 : 135, {
        hands: [
          null,
          [
            [218, 167],
            [207, 178],
            [292, 183],
            [261, 156],
          ][i],
        ],
      }),
      at(
        [252, 252, 341, 291][i],
        [168, 183, 183, 143][i],
        can(i >= 2),
        i === 1 ? 1.5 : 1,
        i === 3 ? 39 : 0,
      ),
      i === 3 && at(358, 185, drops),
    );
  },
  micro_cat(i) {
    return group(
      i === 2 && group(tap, stream),
      person("petya", i === 2 ? 224 : 128, {
        sit: i !== 2,
        hands: [
          null,
          [
            [180, 207],
            [212, 197],
            [308, 167],
            [210, 202],
            [174, 231],
          ][i],
        ],
      }),
      box(186, 253, 105, 34, red, 16),
      oval(238, 254, 52, 10, i >= 3 ? water : white),
      at(i === 4 ? 327 : 393, 248, cat(), 1.1, i === 4 ? -35 : 0),
      i > 0 &&
        i < 4 &&
        at(
          [0, 224, 343, 236][i],
          [0, 193, 166, 193][i],
          glass(i === 2),
          1,
          i === 3 ? 107 : 0,
        ),
      i === 3 && at(263, 232, drops),
    );
  },
  micro_pass(i) {
    return group(
      park,
      person("vova", 93, { hands: [null, [157, i === 1 ? 114 : 171]] }),
      person("dad", 391, { look: -1, hands: [[312, i === 3 ? 98 : 150]] }),
      at(
        ...[
          [165, 196],
          [241, 116],
          [301, 155],
          [239, 85],
          [165, 157],
        ][i],
        ball,
      ),
    );
  },
  micro_cookies(i) {
    return group(
      person("petya", 107, { hands: [null, [185, 192]] }),
      person("gran", 367, {
        look: -1,
        hands: [[i === 2 ? 277 : 329, i === 3 ? 103 : 170]],
      }),
      oval(i ? 222 : 167, 203, 68, 12, white),
      i < 4 &&
        at(
          ...[
            [161, 182],
            [223, 182],
            [277, 161],
            [348, 99],
          ][i],
          cookie,
        ),
      i === 4 && speech(284, 55, heart, true),
    );
  },
  micro_napkin(i) {
    return group(
      person("olya", 132, {
        sit: true,
        hands: [null, i === 3 ? [218, 179] : [171, 209]],
      }),
      person("dad", 360, {
        sit: true,
        look: -1,
        hands: [[i >= 3 ? 264 : 317, i === 4 ? 213 : 181]],
      }),
      table,
      i > 0 && at(323, 224, puddle, i === 4 ? 0.5 : 1),
      at(i ? 377 : 318, i ? 207 : 180, glass(!i), 1, i ? 90 : 0),
      at(
        [135, 135, 135, 240, 278][i],
        [236, 236, 236, 180, 215][i],
        towel,
        0.78,
      ),
      i === 2 && speech(264, 77, at(0, 0, towel, 0.55), true),
    );
  },
  micro_bag(i) {
    return group(
      i === 4 ? park : shelf,
      person("olya", 159, {
        walk: i === 4,
        hands: [null, i >= 2 ? [217, 202] : null],
      }),
      person("mom", 344, {
        look: -1,
        walk: i === 4,
        hands: [
          [272, 180],
          [409, 180],
        ],
      }),
      i === 0
        ? group(table, dot(218, 202, 18, red), oval(265, 189, 14, 30, green))
        : group(
            at(406, 199, bag),
            at(i >= 3 ? 217 : 279, i >= 3 ? 217 : 198, bag, 0.72),
          ),
      i === 2 && speech(230, 52, heart),
    );
  },
  micro_alina_doll(i) {
    return group(
      i >= 3 && sofa,
      person("alina", i >= 3 ? 132 : 117, { hands: [null, [210, 184]] }),
      i < 2 && person("mom", 375, { look: -1, hands: [[285, 172]] }),
      i === 0
        ? group(
            table,
            box(167, 152, 134, 59, pink),
            box(167, 166, 134, 13, white),
            repeat(3, (j) =>
              group(
                box(190 + j * 38, 119, 9, 33, blue),
                oval(195 + j * 38, 112, 5, 9, gold),
              ),
            ),
          )
        : at(
            244,
            i === 2 ? 148 : i >= 3 ? 197 : 169,
            doll(i === 4),
            i === 2 ? 1.9 : 1.13,
            i === 3 ? 90 : 0,
          ),
    );
  },
};

export default function SentencePicture({ storyId, index, label }) {
  const draw = scenes[storyId];
  return (
    <svg
      className="msr-scene"
      role="img"
      aria-label={label}
      viewBox="0 0 480 320"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {box(0, 0, 480, 320, "#faecd5")}
      {box(0, 250, 480, 70, "#e8c59d")}
      {oval(240, 277, 215, 30, "#f8deb4")}
      {draw(index)}
    </svg>
  );
}
