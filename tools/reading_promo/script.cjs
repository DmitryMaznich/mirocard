// Pieces of the lesson video (seconds of the source) and the subtitles over them.
// start: he reads, answers a question, looks for the ending; finish: the story is done and the reward video goes on.
// The adult PIN is typed between 291.4 and 295.3: never put those seconds into the film.
module.exports = {
  start: [
    { from: 0.0, to: 5.65, say: [[0.1, 5.5, "Петя налил в стакан<br>воду из крана."]] },
    { from: 114.9, to: 122.0, say: [[115.0, 119.35, "— Что Петя взял?"], [119.4, 120.25, "— Стакан."], [120.3, 122.0, "— Стакан, умничка!"]] },
    { from: 232.6, to: 241.2, say: [[232.7, 233.7, "В миску…"], [234.6, 235.6, "Миска…"], [236.0, 238.6, "У кота… в миске."], [238.65, 240.0, "— В миске, конечно!"]] },
  ],
  finish: [
    { from: 287.4, to: 291.35, say: [[287.6, 290.55, "— Молодец, это уже<br>намного лучше, Мирон!"]] },
    { from: 295.4, to: 298.4, say: [[297.75, 298.4, "— Молодец!"]] },
  ],
};
