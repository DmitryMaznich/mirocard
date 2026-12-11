import { generateTasks as drawingEngine } from "./drawing/engine.js";
import { generateTasks as flashcardsEngine }          from "./flashcards/engine";
import { generateTasks as oppositeEngine }            from "./opposites/engine";
import { generateTasks as comparisonEngine }           from "./comparison/engine";
import { generateTasks as mathHousesEngine }           from "./math_houses/engine";
import { generateTasks as additionSubtractionEngine }  from "./addition_subtraction/engine";
import { generateTasks as mathTestsEngine }            from "./math_tests/engine.js";
import { generateTasks as readingEngine }              from "./reading/engine";
import { generateTasks as sentencePuzzleEngine }       from "./sentence_puzzle/engine";
import { generateTasks as functionCardsEngine }        from "./function_cards/engine";
import { generateTasks as magneticAlphabetEngine }     from "./magnetic_alphabet/engine";
import { generateTasks as vowelConsonantEngine }       from "./vowel_consonant/engine";
import { generateTasks as narrativeEngine }            from "./narrative/engine";
import { generateTasks as letterWritingEngine }        from "./letter_writing/engine";
import { generateTasks as printLettersEngine }         from "./print_letters/engine.js";
import { generateTasks as streakTrackerEngine }        from "./streak_tracker/engine";
import { generateTasks as columnAdditionEngine }       from "./column_addition/engine.js";
import { generateTasks as placeValueEngine }           from "./place_value/engine.js";
import { generateTasks as writtenLettersEngine }       from "./written_letters/engine.js";
import { generateTasks as printMaterialsEngine }       from "./print_materials/engine.js";
import { generateTasks as wordFormationEngine }        from "./word_formation/engine";
import { generateTasks as phoneticAnalysisEngine }     from "./phonetic_analysis/engine.js";
import { generateTasks as wordAgreementEngine }        from "./word_agreement/engine.js";
import { generateTasks as spatialPrepositionsEngine }  from "./spatial_prepositions/engine.js";
import { generateTasks as propis2Engine }              from "./propis2/engine.js";
import { generateTasks as myPeopleEngine }             from "./my_people/engine.js";
import { generateTasks as dailyOrientationEngine }     from "./daily_orientation/engine.js";
import { generateTasks as letterBridgeEngine }         from "./letter_bridge/engine.js";

import { generateTasks as comparisonLanguagePilotEngine } from "./comparison_language_pilot/engine.js";
import { generateTasks as wordProblemsEngine, previewTask as wordProblemsPreview } from "./word_problems/engine.js";
import { generateTasks as multiplicationEngine } from "./multiplication/engine.js";

export const ENGINE_REGISTRY = {
  drawing: drawingEngine,
  comparison_language_pilot: comparisonLanguagePilotEngine,
  multiplication: multiplicationEngine,
  word_problems: wordProblemsEngine,
  flashcards:            flashcardsEngine,
  comparison:            comparisonEngine,
  math_houses:           mathHousesEngine,
  addition_subtraction:  additionSubtractionEngine,
  math_tests:            mathTestsEngine,
  reading:               readingEngine,
  sentence_puzzle:       sentencePuzzleEngine,
  function_cards:        functionCardsEngine,
  magnetic_alphabet:     magneticAlphabetEngine,
  vowel_consonant:       vowelConsonantEngine,
  opposites:             oppositeEngine,
  narrative:             narrativeEngine,
  letter_writing:        letterWritingEngine,
  print_letters:         printLettersEngine,
  streak_tracker:        streakTrackerEngine,
  column_addition:       columnAdditionEngine,
  place_value:           placeValueEngine,
  written_letters:       writtenLettersEngine,
  print_materials:       printMaterialsEngine,
  word_formation:        wordFormationEngine,
  phonetic_analysis:     phoneticAnalysisEngine,
  word_agreement:        wordAgreementEngine,
  spatial_prepositions:  spatialPrepositionsEngine,
  propis2:               propis2Engine,
  my_people:             myPeopleEngine,
  daily_orientation:     dailyOrientationEngine,
  letter_bridge:         letterBridgeEngine,
};

// One fixed task per mode for the setup screen's preview (ParamsScreen → TaskPreview): the renderer draws it
// as a still frame (`demo` prop) and redraws it on every settings change. Only topics listed here get one.
export const PREVIEW_REGISTRY = {
  word_problems: wordProblemsPreview,
};
