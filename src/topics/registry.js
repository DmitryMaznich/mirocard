import DrawingRenderer from "./renderers/drawing/index.jsx";
import FlashcardsRenderer          from "./renderers/flashcards/index.jsx";
import OppositeRenderer            from "./renderers/opposites/index.jsx";
import ComparisonRenderer          from "./renderers/comparison/index.jsx";
import MathHousesRenderer          from "./renderers/math_houses/index.jsx";
import AdditionSubtractionRenderer from "./renderers/addition_subtraction/index.jsx";
import MathTestsRenderer from "./renderers/math_tests/index.jsx";
import ReadingRenderer             from "./renderers/reading/index.jsx";
import FunctionCardsRenderer       from "./renderers/function_cards/index.jsx";
import VowelConsonantRenderer      from "./renderers/vowel_consonant/index.jsx";
import NarrativeRenderer           from "./renderers/narrative/index.jsx";
import LetterWritingRenderer       from "./renderers/letter_writing/index.jsx";
import PrintLettersRenderer        from "./renderers/print_letters/index.jsx";
import StreakTrackerRenderer        from "./renderers/streak_tracker/index.jsx";
import ColumnAdditionRenderer       from "./renderers/column_addition/index.jsx";
import PlaceValueRenderer           from "./renderers/place_value/index.jsx";
import WrittenLettersRenderer       from "./renderers/written_letters/index.jsx";
import PrintMaterialsRenderer       from "./renderers/print_materials/index.jsx";
import WordFormationRenderer        from "./renderers/word_formation/index.jsx";
import PhoneticAnalysisRenderer      from "./renderers/phonetic_analysis/index.jsx";
import WordAgreementRenderer        from "./renderers/word_agreement/index.jsx";
import SpatialPrepositionsRenderer  from "./renderers/spatial_prepositions/index.jsx";
import Propis2Renderer              from "./renderers/propis2/index.jsx";
import MyPeopleRenderer             from "./renderers/my_people/index.jsx";
import DailyOrientationRenderer     from "./renderers/daily_orientation/index.jsx";
import LetterBridgeRenderer         from "./renderers/letter_bridge/index.jsx";

import ComparisonLanguagePilotRenderer from "./renderers/comparison_language_pilot/index.jsx";
import WordProblemsRenderer from "./renderers/word_problems/index.jsx";
import MultiplicationRenderer from "./renderers/multiplication/index.jsx";

export const RENDERER_REGISTRY = {
  drawing: DrawingRenderer,
  comparison_language_pilot: ComparisonLanguagePilotRenderer,
  multiplication: MultiplicationRenderer,
  word_problems: WordProblemsRenderer,
  flashcards:            FlashcardsRenderer,
  comparison:            ComparisonRenderer,
  math_houses:           MathHousesRenderer,
  addition_subtraction:  AdditionSubtractionRenderer,
  math_tests:            MathTestsRenderer,
  reading:               ReadingRenderer,
  function_cards:        FunctionCardsRenderer,
  vowel_consonant:       VowelConsonantRenderer,
  opposites:             OppositeRenderer,
  narrative:             NarrativeRenderer,
  letter_writing:        LetterWritingRenderer,
  print_letters:         PrintLettersRenderer,
  streak_tracker:        StreakTrackerRenderer,
  column_addition:       ColumnAdditionRenderer,
  place_value:           PlaceValueRenderer,
  written_letters:       WrittenLettersRenderer,
  print_materials:       PrintMaterialsRenderer,
  word_formation:        WordFormationRenderer,
  phonetic_analysis:     PhoneticAnalysisRenderer,
  word_agreement:        WordAgreementRenderer,
  spatial_prepositions:  SpatialPrepositionsRenderer,
  propis2:               Propis2Renderer,
  my_people:             MyPeopleRenderer,
  daily_orientation:     DailyOrientationRenderer,
  letter_bridge:         LetterBridgeRenderer,
};
