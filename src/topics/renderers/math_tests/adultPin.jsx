import { useCallback, useState } from "react";
import { useAppStore } from "@/core/store";
import { getDb, kv } from "@/core/db";
import { api } from "@/core/api";
import PinGateModal from "@/shared/components/PinGateModal";

// The account's adult PIN in front of an action of the sheet screen («Изменить», «Удалить»; owner, 2026-12-17) —
// the same PIN and the same first-time setup as the video bonus (useAdultVideoBonus).
export function useAdultPin() {
  const pinHash = useAppStore((s) => s.settings?.adultPinHash ?? null);
  const patchSettings = useAppStore((s) => s.patchSettings);
  const [pending, setPending] = useState(null); // the action waiting for the PIN
  const ask = useCallback((action) => setPending(() => action), []);
  const setPin = useCallback(async (hash) => {
    patchSettings?.({ adultPinHash: hash });
    try {
      const db = await getDb();
      await kv.set(db, "settings", { ...useAppStore.getState().settings, adultPinHash: hash });
    } catch { /* the store has it */ }
    api.patch("/account/settings", { adultPinHash: hash }).catch(() => {});
  }, [patchSettings]);
  const modal = pending
    ? <PinGateModal pinHash={pinHash} onSetPin={setPin} onCancel={() => setPending(null)} onSuccess={() => { const a = pending; setPending(null); a(); }} />
    : null;
  return { ask, modal };
}
