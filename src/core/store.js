import { create } from "zustand";
import { getUiLanguage, subscribeUiLanguage } from "@/shared/i18n/uiLanguage.js";
import { accountLanguages } from "./languageSync.js";
import { BUILTIN_TOPICS, BUILTIN_TOPIC_IDS, applyBuiltinVisibility } from "@/topics/builtinTopics";
import { withMyLanguages } from "@/topics/renderers/propis2/myLanguagesView.js";

export const useAppStore = create((set) => ({
  // ─── Navigation ────────────────────────────────────────────────────────────
  screen: "boot",
  // previousScreen: where the user came from, for screens whose back button
  // should return there (the subscription screen: account or topic catalogue).
  previousScreen: null,
  setScreen: (screen) => set((state) => (state.screen === screen ? { screen } : { screen, previousScreen: state.screen })),
  topicLanguageRequest: null,
  setTopicLanguageRequest: (topicLanguageRequest) => set({ topicLanguageRequest }),
  // Where a session launched from a non-standard entry point (e.g. the
  // Planner's recipe list) should return to instead of the usual "texts"
  // screen. Null means "use the default flow".
  sessionReturnScreen: null,
  setSessionReturnScreen: (sessionReturnScreen) => set({ sessionReturnScreen }),
  // Which lesson-plan checklist item (see src/features/lessonPlan) launched
  // the session currently in progress, if it was started via "Играть это".
  // Read once when the session completes to auto-mark that item done, then
  // cleared — mirrors sessionReturnScreen's "read once, then null" pattern.
  activeLessonPlanItemId: null,
  setActiveLessonPlanItemId: (activeLessonPlanItemId) => set({ activeLessonPlanItemId }),
  // In-memory portions choice for the recipe session about to start.
  // Bypasses the persisted settings round-trip (IndexedDB + server pull),
  // which can race and clobber a value just saved via saveRecipeSettings.
  // The reading renderer reads it once on mount, then it's cleared.
  // Plan chosen on the marketing landing page before the user was logged
  // in — read once by the Subscription screen after the normal boot/login
  // flow lands on "home", then cleared. See App.jsx's ?plan= handling.
  pendingCheckoutPlan: null,
  setPendingCheckoutPlan: (pendingCheckoutPlan) => set({ pendingCheckoutPlan }),

  subscription: null,
  setSubscription: (subscription) => set({ subscription }),

  checkoutUrl: null,
  checkoutOrderId: null,
  setCheckout: (checkoutUrl, checkoutOrderId) => set({ checkoutUrl, checkoutOrderId }),

  sessionPortionsOverride: null,
  setSessionPortionsOverride: (sessionPortionsOverride) => set({ sessionPortionsOverride }),
  // Same idea as sessionPortionsOverride, for a recipe's option-group
  // choices (e.g. topping) — { groupId: string[] }. Null means "use
  // whatever was saved last time via saveRecipeOptionSelections".
  sessionOptionsOverride: null,
  setSessionOptionsOverride: (sessionOptionsOverride) => set({ sessionOptionsOverride }),
  // Same idea as sessionPortionsOverride, for a recipe's per-ingredient
  // stepper overrides on the cook-start screen — { [key]: absoluteValue }.
  // Null means "use whatever was saved last time via saveRecipeSettings".
  sessionIngredientOverrides: null,
  setSessionIngredientOverrides: (sessionIngredientOverrides) => set({ sessionIngredientOverrides }),
  sessionExitPromptOpen: false,
  openSessionExitPrompt:  () => set({ sessionExitPromptOpen: true }),
  closeSessionExitPrompt: () => set({ sessionExitPromptOpen: false }),
  activeSessionSnapshot: null,
  setActiveSessionSnapshot: (activeSessionSnapshot) => set({ activeSessionSnapshot }),
  clearActiveSessionSnapshot: () => set({ activeSessionSnapshot: null }),

  // ─── Email verification ────────────────────────────────────────────────────
  pendingVerificationEmail: null,
  setPendingVerificationEmail: (email) => set({ pendingVerificationEmail: email }),
  verifyEmailToken: null,
  setVerifyEmailToken: (token) => set({ verifyEmailToken: token }),
  // Google sign-in of a new person, waiting for the "one more step" screen:
  // { signupCode, email, firstName, lastName } from /auth/google/exchange.
  googleSignup: null,
  // One-shot message for the login screen (e.g. a failed Google sign-in).
  authNotice: null,
  // A server-verified login blocked only by reading this same account's local copy.
  // Memory only; never persisted or included in diagnostic codes.
  loginRecovery: null,
  // Timestamp (ms) before which "Отправить повторно" stays disabled. Lives
  // in the store rather than component state so bouncing away from this
  // screen and back (e.g. via the login screen's email_not_verified path)
  // doesn't reset it — that reset is what let panicked users re-trigger
  // resend fast enough to invalidate a link they hadn't opened yet.
  verificationResendAvailableAt: 0,
  setVerificationResendAvailableAt: (verificationResendAvailableAt) => set({ verificationResendAvailableAt }),
  passwordResetToken: null,
  setPasswordResetToken: (token) => set({ passwordResetToken: token }),

  // ─── Auth ──────────────────────────────────────────────────────────────────
  account: null,
  token: null,
  setAccount: (account) => set({ account }),
  setToken: (token) => set({ token }),
  logout: () => {
    accountLanguages.disconnect();
    set({
      account: null,
      token: null,
      loginRecovery: null,
      students: [],
      myPeoplePreparationScope: null,
      myPeopleLaunchPlan: null,
      ownedTopics: [],
      activeSessionSnapshot: null,
      screen: "login",
    });
  },

  // ─── Settings ──────────────────────────────────────────────────────────────
  settings: {
    uiLanguage: getUiLanguage(),
    cardLanguage: "ru",
    adultPinHash: null,
    pushAppUpdates: true,
    pushTopicUpdates: true,
    pushReminders: false,
    adultConfirmAdvance: false,
    tapToAdvance: true,
    autoAdvanceDelay: 3,
    physicalKeyboard: false,
  },
  setSettings: (settings) => set({ settings }),
  patchSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

  // ─── Sync ──────────────────────────────────────────────────────────────────
  syncStatus: "idle",
  serverRevision: 0,
  setSyncStatus: (syncStatus) => set({ syncStatus }),
  setServerRevision: (serverRevision) => set({ serverRevision }),

  // ─── Students ──────────────────────────────────────────────────────────────
  editingStudentId: null,
  setEditingStudentId: (id) => set({ editingStudentId: id }),
  // Where StudentEditScreen's "Сохранить"/back should return to, for the
  // one call site that opens it directly instead of from the students list
  // (Home's "add your first student" empty state). Read once, then cleared
  // — mirrors sessionReturnScreen's pattern. Null means "use the usual
  // students-list destination".
  studentEditReturnScreen: null,
  setStudentEditReturnScreen: (studentEditReturnScreen) => set({ studentEditReturnScreen }),
  // Where "Мои люди" settings go back to: the mode list when opened from
  // there, otherwise the student card it has always returned to.
  myPeoplePreparationScope: null,
  setMyPeoplePreparationScope: (myPeoplePreparationScope) => set({ myPeoplePreparationScope }),
  myPeopleLaunchPlan: null,
  setMyPeopleLaunchPlan: (myPeopleLaunchPlan) => set({ myPeopleLaunchPlan }),
  myPeopleReturnScreen: null,
  setMyPeopleReturnScreen: (myPeopleReturnScreen) => set({ myPeopleReturnScreen }),
  // The tab "Мои люди" settings open on when a link names what's missing
  // (e.g. «Личные данные» for «Обо мне»); read once on open.
  myPeopleInitialTab: null,
  setMyPeopleInitialTab: (myPeopleInitialTab) => set({ myPeopleInitialTab }),
  // Same for "Важные даты": opened from the student card or from the
  // "Сегодня" topic's settings.
  importantDatesReturnScreen: null,
  setImportantDatesReturnScreen: (importantDatesReturnScreen) => set({ importantDatesReturnScreen }),

  students: [],
  setStudents: (students) => set({ students }),
  upsertStudent: (student) => set((s) => {
    const idx = s.students.findIndex((x) => x.id === student.id);
    const next = [...s.students];
    if (idx >= 0) next[idx] = { ...next[idx], ...student };
    else next.push(student);
    return { students: next };
  }),
  removeStudent: (id) => set((s) => ({
    students: s.students.filter((x) => x.id !== id),
  })),

  // ─── Topics ────────────────────────────────────────────────────────────────
  ownedTopics: [],
  builtinVisibility: {},
  archivedTopicIds: [],
  // A search the topic library opens with once (TopicLinkScreen: «установить тему» goes to the
  // catalog on that topic); the library takes it and clears it.
  topicLibraryQuery: "",
  setTopicLibraryQuery: (topicLibraryQuery) => set({ topicLibraryQuery }),
  setArchivedTopicIds: (archivedTopicIds) => set((s) => ({
    archivedTopicIds,
    topicRecords: applyBuiltinVisibility(s.topicRecords, s.builtinVisibility, archivedTopicIds),
    ...(archivedTopicIds.includes(s.activeTopicId) ? {
      activeTopicId: null, activeModeId: null, activeSessionSnapshot: null, screen: "topics",
    } : {}),
  })),
  topicRecords: [...BUILTIN_TOPICS],
  setOwnedTopics: (ownedTopics) => set({ ownedTopics }),
  setTopicRecords: (topicRecords) => set((s) => ({
    topicRecords: applyBuiltinVisibility(topicRecords ?? [], s.builtinVisibility ?? {}, s.archivedTopicIds ?? []).map((r) => withMyLanguages(r, s.myLanguages)),
  })),
  upsertTopicRecord: (record) => set((s) => {
    if (BUILTIN_TOPIC_IDS.has(record.meta.id) || s.archivedTopicIds.includes(record.meta.id)) return s;
    return {
      topicRecords: [
        ...s.topicRecords.filter((r) => r.meta.id !== record.meta.id),
        withMyLanguages(record, s.myLanguages),
      ],
    };
  }),
  // «Мои языки» of «Прописи» (topics/renderers/propis2/myLanguages.js): the decks that use them show only those languages' modes
  myLanguages: null,
  setMyLanguages: (myLanguages) => set((s) => ({ myLanguages, topicRecords: s.topicRecords.map((r) => withMyLanguages(r, myLanguages)) })),
  upsertOwnedTopic: (topic) => set((s) => {
    const idx = s.ownedTopics.findIndex((x) => x.topicId === topic.topicId);
    const next = [...s.ownedTopics];
    if (idx >= 0) next[idx] = { ...next[idx], ...topic };
    else next.push(topic);
    return { ownedTopics: next };
  }),

  // ─── Planner ───────────────────────────────────────────────────────────────
  plannerStudentId: null,
  setPlannerStudentId: (id) => set({ plannerStudentId: id }),
  // Which modeView PlannerShoppingScreen should open on next mount (e.g. the
  // hub's "В магазин" card wants the in-store checklist, not the category
  // grid). Read once on mount, then cleared — mirrors how PlannerMenuScreen
  // used to consume plannerInitialView before Меню became its only view.
  plannerShoppingInitialMode: null,
  setPlannerShoppingInitialMode: (plannerShoppingInitialMode) => set({ plannerShoppingInitialMode }),
  // Which Home tab ("session" | "planner" | "lesson_plan") to land on.
  // HomeScreen's own tab state is local (resets on remount), so without
  // this, navigating back from a sub-screen (setScreen('home')) always
  // dropped the user onto "Занятие" instead of back onto the tab they came
  // from (e.g. "Меню и магазин" or "План занятий").
  homeActiveTab: "session",
  setHomeActiveTab: (homeActiveTab) => set({ homeActiveTab }),

  // ─── Instructions ───────────────────────────────────────────────────────────
  activeInstructionId: null,
  setActiveInstructionId: (id) => set({ activeInstructionId: id }),
  instructionConstructorId: null,
  setInstructionConstructorId: (id) => set({ instructionConstructorId: id }),

  // ─── Session setup ─────────────────────────────────────────────────────────
  activeStudentId: null,
  activeTopicId: null,
  activeTextId: null,
  activeText: null,
  activeModeId: null,
  chatScriptOverride: null,   // { topicId, text, contactOverride } — отредактированный скрипт до запуска чата
  setActiveStudentId:           (id) => set({ activeStudentId: id }),
  setActiveTopicId:             (id) => set({ activeTopicId: id, activeTextId: null, activeText: null, activeModeId: null }),
  setActiveTextId:              (id) => set({ activeTextId: id, activeModeId: null }),
  setActiveText:                (text) => set({ activeText: text, activeTextId: text?.id ?? null, activeModeId: null }),
  setActiveModeId:              (id) => set({ activeModeId: id }),
  setChatScriptOverride:        (topicId, text, contactOverride = null) => set({ chatScriptOverride: { topicId, text, contactOverride } }),
  clearChatScriptOverride:      () => set({ chatScriptOverride: null }),

  // ─── Student-topic links ───────────────────────────────────────────────────
  studentTopicLinks: {},
  setStudentTopicLinks: (links) => set({ studentTopicLinks: links }),
  upsertStudentTopicLink: (studentId, topicId, patch) => set((s) => {
    const key = `${studentId}_${topicId}`;
    return {
      studentTopicLinks: {
        ...s.studentTopicLinks,
        [key]: { ...s.studentTopicLinks[key], ...patch },
      },
    };
  }),

  // ─── Concept progress ──────────────────────────────────────────────────────
  conceptProgress: {},
  setConceptProgress: (progress) => set({ conceptProgress: progress }),
  upsertConceptProgress: (studentId, topicId, conceptId, patch) => set((s) => {
    const key = `${studentId}_${topicId}_${conceptId}`;
    return {
      conceptProgress: {
        ...s.conceptProgress,
        [key]: { ...s.conceptProgress[key], ...patch },
      },
    };
  }),

  // ─── Sessions ──────────────────────────────────────────────────────────────
  sessions: [],
  setSessions:   (sessions) => set({ sessions }),
  appendSession: (session)  => set((s) => ({ sessions: [...s.sessions.filter(item => item.id !== session.id), session] })),

  // ─── Build info ───────────────────────────────────────────────────────────
  buildInfo: {
    version:   typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev",
    buildTime: typeof __BUILD_TIME__  !== "undefined" ? __BUILD_TIME__  : "dev",
    gitSha:    typeof __GIT_SHA__     !== "undefined" ? __GIT_SHA__     : "dev",
  },
}));

// Keep the existing settings contract aligned without changing cardLanguage.
subscribeUiLanguage(() => {
  useAppStore.setState((state) => ({ settings: { ...state.settings, uiLanguage: getUiLanguage() } }));
});
accountLanguages.subscribe(() => {
  const language = accountLanguages.getSnapshot();
  if (language.accountId) {
    useAppStore.setState((state) => ({ settings: { ...state.settings, cardLanguage: language.cardLanguage } }));
  }
});
