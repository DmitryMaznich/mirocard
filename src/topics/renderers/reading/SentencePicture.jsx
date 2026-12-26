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
const windowPane = group(
  box(160, 20, 160, 129, white),
  box(168, 28, 144, 111, "#cce8f4"),
  box(235, 23, 9, 119, white),
  box(146, 139, 188, 12, wood),
);
const heart = shape(
  "M0 17 Q-35 -6 -15 -15 Q-6 -19 0 -9 Q7 -19 15 -15 Q35 -6 0 17",
  red,
);
const question = group(
  line("M-10 -10 C-10 -30 20 -24 9 -8 L0 0 V5", ink, 6),
  dot(0, 16, 4, ink),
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
const no = group(line("M-12 -12L12 12 M-12 12L12 -12", red, 7));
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

const bench = group(
  box(-70, -50, 140, 41, wood),
  box(-70, 0, 140, 12, wood),
  box(-60, 10, 10, 37, hair),
  box(50, 10, 10, 37, hair),
);
const hat = group(
  dot(0, 0, 33, red),
  box(-36, -3, 72, 16, gold),
  dot(0, -34, 11, gold),
);
const horse = group(
  oval(0, 0, 71, 29, wood),
  box(44, -60, 29, 64, wood),
  oval(72, -56, 31, 17, wood),
  dot(69, -60, 4, ink),
  line("M-65 -3Q-95 3 -93 31", hair, 11),
  ...[-42, 42].map((x) => group(dot(x, 35, 18, ink), dot(x, 35, 7, gold))),
);
const bird = group(
  oval(0, 0, 24, 17, gold),
  dot(15, -13, 13, ink),
  dot(19, -16, 3, white),
  oval(-9, -3, 17, 9, blue),
  shape("M26 -16L39 -11L26 -8", wood),
);
const feeder = group(
  box(-48, 16, 96, 10, wood),
  box(-41, -29, 7, 48, wood),
  box(34, -29, 7, 48, wood),
  shape("M-54 -24L0 -57L54 -24", red),
);
const umbrella = group(
  line("M0 0V117Q-2 145 -21 122", ink, 6),
  shape("M-97 0Q0 -127 97 0", red),
  shape("M-36 0Q0 -127 36 0", gold),
);
const bike = group(
  ...[-43, 43].map((x) => group(dot(x, 0, 31, ink), dot(x, 0, 25, "#d7e5df"))),
  line("M-43 0L-19 -42L1 0H-43M1 0L29 -47H-19M43 0L22 -62H9", blue, 6),
  line("M-35 -47H-15", ink, 8),
);
const hedgehog = group(
  repeat(12, (j) => at(0, 0, shape("M-10 0L0 -40L12 0", hair), 1, 15 * j - 80)),
  oval(0, 0, 36, 22, hair),
  oval(29, 6, 20, 14, "#e0b789"),
  dot(35, 4, 3, ink),
  dot(49, 9, 4, ink),
);
const arrows = group(line("M-30 -6H30L21 -15M30 7H-30L-21 16", teal));
const seeds = repeat(6, (j) => dot(-24 + j * 9, 11 - (j % 2) * 4, 3, hair));
const tray = group(
  box(-79, -29, 158, 58, grey),
  repeat(3, (j) => at(j * 48 - 48, 0, cookie)),
);
const extended = {
  whose_ball(i) {
    const pull = i >= 3 && i <= 6;
    return group(
      i >= 6 && person("mom", 240, { y: 249, size: 0.92 }),
      person("friend", pull ? 159 : 89, {
        sit: true,
        sad: i === 5,
        hands: [null, [pull ? 212 : i === 2 ? 157 : 141, pull ? 213 : 229]],
      }),
      person("vova", pull ? 321 : 391, {
        sit: true,
        look: -1,
        sad: i === 5,
        hands: [[pull ? 268 : i === 2 ? 289 : 339, pull ? 213 : 226]],
      }),
      at(
        [240, 161, 182, 214, 222, 240, 240, 240, 240, 240, 240, 155, 325, 228][
          i
        ],
        pull ? 215 : 263,
        ball,
      ),
      i === 2 && speech(312, 69, at(0, 0, ball, 0.6), true),
      i === 4 && speech(102, 58, no),
      i === 6 && speech(333, 54, at(0, 0, ball, 0.65), true),
      i === 7 &&
        speech(
          342,
          50,
          group(
            dot(-23, 0, 10, blue),
            dot(0, 0, 10, gold),
            dot(25, 0, 12, red),
          ),
          true,
        ),
      i === 8 && speech(139, 53, arrows),
      i === 9 &&
        group(
          ...[91, 384].map((x) =>
            repeat(5, (j) => dot(x - 36 + j * 18, 64, 7, teal)),
          ),
        ),
      i === 10 && group(at(89, 69, yes), at(391, 69, yes)),
      i === 13 && at(240, 197, arrows),
    );
  },
  help_mommy(i) {
    return group(
      i < 5 && park,
      person("mom", 325, {
        walk: i === 0 || i === 4,
        sad: i < 3,
        look: -1,
        hands: [[256, 176]],
      }),
      i > 0 &&
        person("vova", 127, {
          walk: i === 4,
          hands: [null, i > 1 ? [202, 179] : null],
        }),
      i >= 5 && table,
      at([258, 258, 258, 229, 202, 240, 240, 240][i], i >= 5 ? 151 : 197, bag),
      i === 2 && speech(188, 49, at(0, 0, bag, 0.45)),
      i === 6 && speech(226, 49, heart, true),
      i === 7 && at(238, 53, yes),
    );
  },
  whose_horse(i) {
    return group(
      person("petya", 98, { hands: [null, i === 4 ? [173, 136] : null] }),
      i > 0 &&
        person("friend", i === 5 ? 289 : i === 1 ? 408 : 372, {
          look: -1,
          sit: i === 5,
          y: i === 5 ? 251 : 282,
          walk: i === 1,
        }),
      at(i === 5 ? 292 : 221, 239, horse, 0.9),
      i === 2 && speech(299, 57, at(0, 8, horse, 0.42), true),
      i === 3 && speech(299, 57, question, true),
      i === 4 && speech(173, 57, yes),
      i === 6 && speech(299, 57, heart, true),
      i === 7 && group(at(112, 43, yes), at(370, 43, heart)),
    );
  },
  lost_mitten(i) {
    const home = i >= 4 && i <= 7,
      x = [84, 98, 102, 337, 121, 121, 121, 121, 89, 87, 135, 138][i];
    return group(
      !home &&
        group(
          park,
          at(215, 230, bench),
          swings,
          repeat(8, (j) => oval(21 + 60 * j, 303 - (j % 3) * 8, 9, 4, wood)),
        ),
      i >= 5 && person("mom", 397, { look: -1, walk: i === 8 }),
      person("vova", x, {
        walk: [0, 3, 8].includes(i),
        sad: home && i < 7,
        hands: [null, i === 10 ? [193, 169] : i === 4 ? [134, 86] : null],
      }),
      i < 2 && at(x, 84, hat),
      i === 1 && at(150, 120, drops, 0.6),
      !home && i >= 2 && i < 10 && at(215, 215, hat),
      i === 5 && speech(283, 51, question, true),
      i === 6 && speech(283, 51, at(0, 8, hat, 0.6), true),
      i === 7 && speech(213, 52, at(0, 5, bench, 0.49)),
      i === 9 && at(213, 142, yes),
      i === 10 && at(213, 166, hat),
      i === 11 && at(x, 85, hat),
    );
  },
  bird_feeder(i) {
    return group(
      windowPane,
      repeat(8, (j) => dot(179 + j * 17, 41 + 21 * (j % 4), 4, white)),
      person("anya", 87, { hands: [null, i === 5 ? [190, 161] : null] }),
      i > 0 &&
        person("dad", 391, { look: -1, hands: [i === 6 ? [303, 96] : null] }),
      i < 4 && at(260, 122, bird),
      i === 1 && speech(151, 46, question),
      i === 2 && speech(292, 53, group(seeds, no), true),
      i === 3 && speech(154, 49, at(0, 7, feeder, 0.6)),
      i >= 4 && at(240, i >= 6 ? 109 : 213, group(feeder, i >= 5 && seeds)),
      i === 5 && at(215, 167, seeds, 0.9, 59),
      i >= 7 && group(at(218, 100, bird, 0.7, 24), at(265, 94, bird, 0.73, 15)),
      i === 8 && at(137, 53, heart),
      i === 9 && at(242, 218, heart, 1.4),
    );
  },
  rainy_walk(i) {
    const out = i === 7 || i === 8;
    return group(
      out ? group(park, at(240, 284, puddle)) : windowPane,
      i > 0 &&
        repeat(15, (j) =>
          at(
            178 + (j % 5) * 29,
            40 + 29 * Math.floor(j / 5),
            line("M0 0l-5 13", blue, 3),
          ),
        ),
      person("olya", 102, {
        sad: i === 2 || i === 3,
        walk: i === 7,
        boots: i >= 6 && i <= 8,
        hands: [null, i >= 6 && i <= 8 ? [146, 165] : null],
      }),
      i < 9 && person("dad", 384, { look: -1, walk: i === 7, boots: out }),
      i === 3 && speech(167, 52, question),
      i === 4 && speech(300, 54, yes, true),
      i === 5 &&
        speech(
          299,
          56,
          group(at(-15, -8, umbrella, 0.24), at(12, 17, boot, 0.55)),
          true,
        ),
      i >= 6 && i <= 8 && at(146, 65, umbrella, 0.84),
      out && at(367, 52, umbrella, 0.77),
      i === 8 && at(184, 250, yes),
      i >= 9 &&
        group(at(340, 142, umbrella), at(231, 280, boot), at(298, 280, boot)),
      i === 10 && at(231, 165, yes),
    );
  },
  planting_flower(i) {
    const high = i >= 6;
    return group(
      windowPane,
      person("gran", 385, { look: -1, hands: [i === 3 ? [282, 160] : null] }),
      i > 0 &&
        person("friend", 93, { hands: [null, [166, i === 7 ? 105 : 186]] }),
      !high && table,
      at(
        239,
        high ? 109 : 205,
        group(
          pot,
          i >= 3 && oval(0, 0, 27, 6, hair),
          i >= 4 && at(0, 0, flower, high ? 0.76 : 1),
          i >= 8 && oval(-16, -11, 17, 6, green),
        ),
      ),
      (i === 1 || i === 2 || i === 3) && at(175, 193, flower, 0.76),
      i === 2 && speech(158, 58, at(0, -7, pot, 0.6)),
      i === 3 && at(275, 164, seeds, 1, 65),
      (i === 5 || i === 7) &&
        at(
          154,
          high ? 82 : 163,
          group(at(0, 0, can(true), 0.8, 29), at(54, 22, drops, 0.65)),
        ),
      i === 9 && at(238, 206, heart),
    );
  },
  hedgehog(i) {
    return group(
      park,
      person("anya", i === 8 ? 75 : 99, {
        hands: [null, i === 2 ? [182, 212] : null],
      }),
      i >= 2 && i <= 8 && person("gran", 274, { look: -1 }),
      at(
        [190, 298, 334, 336, 340, 344, 351, 358, 366, 375, 412, 428][i],
        271,
        hedgehog,
        0.87,
      ),
      dot(447, 237, 50, green),
      dot(405, 261, 32, green),
      dot(448, 274, 39, green),
      i === 2 && speech(163, 53, question),
      i === 3 && speech(360, 49, no, true),
      i === 4 && speech(360, 49, group(at(0, 0, hedgehog, 0.6), no), true),
      i === 5 &&
        speech(
          360,
          49,
          group(dot(-12, 0, 19, green), at(7, 6, hedgehog, 0.45)),
          true,
        ),
      i === 6 &&
        speech(166, 51, group(oval(0, 0, 23, 14, blue), dot(0, 0, 7, ink))),
      i === 7 && speech(360, 49, yes, true),
      i === 8 && at(211, 300, arrows, 1.6),
      i === 11 && at(233, 95, heart),
    );
  },
  tidy_toys(i) {
    return group(
      person("petya", 108, { sit: i > 0 && i < 7 }),
      person("olya", i === 0 ? 408 : 373, {
        look: -1,
        sit: i > 0 && i < 7,
        walk: i === 0,
      }),
      i > 0 &&
        i < 8 &&
        repeat(4, (j) =>
          at(
            i === 1 ? 240 : i === 6 ? 215 + (j % 2) * 39 : 164 + j * 51,
            i === 1
              ? 273 - 37 * j
              : i === 6
                ? 212 + 38 * Math.floor(j / 2)
                : 266 + (j % 2) * 16,
            cube(j % 2 ? blue : red),
          ),
        ),
      i >= 6 && box(179, 226, 122, 66, wood),
      i === 3 && speech(178, 55, box(-27, -13, 54, 26, wood)),
      i === 4 && speech(292, 61, yes, true),
      i === 5 && group(at(102, 63, cube(red)), at(364, 63, cube(blue))),
      i === 8 && at(240, 173, yes, 1.4),
    );
  },
  red_pencil(i) {
    return group(
      person("anya", 100, {
        sad: i === 2,
        hands: [null, i === 6 ? [171, 202] : null],
      }),
      i >= 3 && person("petya", 387, { look: -1 }),
      table,
      box(55, 197, 135, 79, teal),
      at(123, 218, pencil(gold)),
      at(123, 249, pencil(blue)),
      i >= 3 &&
        at(
          [0, 0, 0, 361, 353, 255, 231, 283, 358, 365, 364][i],
          i === 6 ? 188 : 213,
          pencil(red),
          0.9,
          i === 6 ? -48 : 0,
        ),
      i === 1 && speech(170, 53, group(at(0, 0, pencil(red), 0.6), no)),
      i === 3 && speech(168, 55, question),
      i === 4 && speech(304, 51, yes, true),
      i === 5 && speech(304, 51, arrows, true),
      i >= 6 && group(box(198, 217, 96, 88, white), at(245, 294, flower, 0.84)),
      i === 8 && speech(168, 57, heart),
      i === 9 && speech(309, 52, heart, true),
      i === 10 && at(241, 89, yes),
    );
  },
  zebra_crossing(i) {
    const ride = i < 2 || i === 6,
      x = [84, 99, 99, 99, 99, 234, 390, 246][i];
    return group(
      park,
      box(186, 187, 154, 133, ink),
      repeat(5, (j) => box(192 + j * 30, 221, 17, 83, white, 1)),
      box(321, 77, 8, 143, grey),
      box(300, 19, 50, 92, ink),
      dot(325, 43, 16, i < 4 ? red : grey),
      dot(325, 86, 16, i >= 4 ? "#5cdb83" : grey),
      ...["dad", "vova"].map((name, j) =>
        group(
          person(name, x - 46 + j * 78, {
            size: 0.66,
            y: ride ? 242 : 278,
            sit: ride,
            walk: !ride && i === 5,
          }),
          at(x - 36 + j * 78, 264, bike, 0.68),
        ),
      ),
      i === 2 && speech(148, 68, at(0, 7, bike, 0.5)),
      i === 4 && at(265, 87, yes),
      i === 7 && at(245, 56, yes),
    );
  },
  cookies(i) {
    return group(
      person("olya", 93, { hands: [null, [167, 178]] }),
      person(i >= 6 ? "dad" : "mom", 385, {
        look: -1,
        hands: [[316, i >= 7 ? 103 : 186]],
      }),
      table,
      i < 2 && oval(304, 213, 50, 24, "#f8e0a9"),
      i === 1 && repeat(3, (j) => dot(137 + j * 36, 199, 16, "#f8e0a9")),
      i === 2 && at(237, 213, tray),
      (i === 3 || i === 4) &&
        group(box(145, 165, 196, 129, ink), at(243, 229, tray)),
      i === 4 &&
        repeat(3, (j) =>
          at(199 + j * 41, 147, line("M0 0q15 -12 0 -25t0 -25", wood)),
        ),
      i >= 5 &&
        group(
          oval(229, 219, 75, 17, white),
          at(200, 204, cookie),
          at(244, 205, cookie),
          at(i < 7 ? (i === 5 ? 167 : 281) : 344, i < 7 ? 175 : 104, cookie),
        ),
      i === 6 && speech(169, 55, at(0, 0, cookie)),
      i === 7 && speech(299, 49, heart, true),
      i === 8 && speech(299, 49, yes, true),
      i === 9 && at(97, 48, heart),
      i === 10 && at(449, 34, heart),
    );
  },
};

export default function SentencePicture({ storyId, index, label }) {
  const draw = scenes[storyId] ?? extended[storyId];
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
