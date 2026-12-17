// «Листы по математике»: the topic is a full screen of its own (index.jsx) with one entry (deck 0.3.0): the list of
// sheets → the sheet screen → solving or the editor. The engine only hands it one task; the old mode «solve» (decks
// before 0.3.0, a saved «Продолжить») opens the same screen. The examples themselves are made per block (blocks.js).
export function generateTasks() {
  return [{ type: "math_tests_constructor", id: "math_tests" }];
}
