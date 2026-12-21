import { findAccountByEmail } from "./account-repository.mjs";

const ownerEmail = "dmaznichenko@gmail.com";

// Seed the owner's personal catalog entry once. An existing row, including a
// revoked assignment, is left to the normal administrator controls.
export function assignWordProblemsPreview(db) {
  const owner = findAccountByEmail(db, ownerEmail);
  if (!owner) return { status: "No active owner account found" };
  const { changes } = db.prepare(`
    INSERT INTO account_topic_assignments (account_id, topic_id, assigned_as, assigned_at)
    VALUES (?, 'word_problems', 'individual', ?)
    ON CONFLICT(account_id, topic_id) DO NOTHING
  `).run(owner.id, new Date().toISOString());
  if (changes) return { status: "Assigned to owner", accountId: owner.id };
  const existing = db.prepare(`
    SELECT revoked_at, assigned_as FROM account_topic_assignments
    WHERE account_id = ? AND topic_id = 'word_problems'
  `).get(owner.id);
  return existing?.revoked_at === null && existing.assigned_as === "individual"
    ? { status: "Owner assignment already exists", accountId: owner.id }
    : { status: "Owner assignment inactive" };
}
