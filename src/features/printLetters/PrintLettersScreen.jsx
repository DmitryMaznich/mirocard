import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/core/store";
import { RENDERER_REGISTRY } from "@/topics/registry";
import { loadRenderer } from "@/topics/rendererLoader";
import { ENGINE_REGISTRY } from "@/topics/renderers/engineRegistry";
import { lessonLanguage } from "@/topics/lessonLanguage";
import { accountKv } from "@/topics/accountKv";
import { makePrintLettersPdf } from "./printLettersPdf";
import { getDb, kv } from "@/core/db";
import { translateUi } from "@/shared/i18n/uiLanguage.js";
import { flushQueue } from "@/core/syncApi";
import { persistSessionRecord } from "@/features/session/sessionPersistence";
import { fullScreenSessionRecord } from "./fullScreenSession";

// «Печатные буквы» owns a full screen, like propis2's Propis2Home (owner, 2026-11-03: the
// constructor must not sit under the session header). App's ParamsRoute sends the topic here
// instead of the settings screen; the renderer itself comes from the installed deck ZIP
// (loadRenderer), the bundled copy until that has loaded or if it fails. The renderer and engine
// are looked up by the topic's own renderer id.
export default function PrintLettersScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const activeTopicId = useAppStore((s) => s.activeTopicId);
  const activeModeId = useAppStore((s) => s.activeModeId);
  const record = useAppStore((s) => s.topicRecords.find((r) => r.meta.id === s.activeTopicId));
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const linkParams = useAppStore((s) => s.studentTopicLinks[`${s.activeStudentId}_${s.activeTopicId}`]?.params);
  const appendSession = useAppStore((s) => s.appendSession);
  const mode = record?.modes?.find((m) => m.id === activeModeId) ?? record?.modes?.find((m) => m.type === "constructor") ?? record?.modes?.[0];

  const rendererId = record?.meta.renderer ?? "print_letters";
  const [Renderer, setRenderer] = useState(() => RENDERER_REGISTRY[rendererId] ?? null);
  useEffect(() => {
    if (!activeTopicId) return undefined;
    let alive = true;
    loadRenderer(activeTopicId).then((R) => { if (alive && R) setRenderer(() => R); }).catch(() => {});
    return () => { alive = false; };
  }, [activeTopicId]);

  const lang = lessonLanguage(record, linkParams);
  const task = useMemo(() => (record && mode ? ENGINE_REGISTRY[rendererId]?.(mode, record.cards, 1, { writingLang: lang })?.[0] ?? null : null), [record, mode, rendererId, lang]);
  const onBack = () => setScreen((record?.modes?.length ?? 0) > 1 ? "modes" : "home");
  const onSessionResult = async (result) => {
    if (!record || !mode || !activeStudentId) return;
    const session = fullScreenSessionRecord({ result, studentId: activeStudentId, record, mode });
    try {
      const db = await getDb();
      await kv.set(db, "lastContext", { studentId: activeStudentId, topicId: record.meta.id, textId: null, modeId: mode.id });
      const saved = await persistSessionRecord(db, session);
      appendSession(saved);
      flushQueue().catch(() => {});
    } catch {
      appendSession(session); // at least this run of the app shows it
    }
  };

  if (!record || !Renderer || !task) return <div className="screen-center">{translateUi("common.loading")}</div>;
  return <Renderer task={task} topicRecord={record} accountKv={accountKv} makePdf={makePrintLettersPdf} onBack={onBack} onSessionResult={onSessionResult} fullScreen />;
}
