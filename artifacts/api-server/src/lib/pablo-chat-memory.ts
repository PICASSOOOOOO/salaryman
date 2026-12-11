import { and, desc, eq } from "drizzle-orm";
import { db, pabloMemoriesTable, usersTable, vaultAccessEventsTable } from "@workspace/db";
import type { PabloMemoryCandidate } from "./pablo-response";
import { decryptPabloMemory, encryptPabloMemory } from "./user-data-text-crypto";

const MEMORY_SOURCE = "pablo-chat";
const SECRET_LIKE_TEXT = /(?:\b(?:api[_ -]?key|password|passwd|client[_ -]?secret|access[_ -]?token|refresh[_ -]?token|bearer|authorization|session(?:[_ -]?(?:token|id))?|cookie|private[_ -]?key)\b\s*(?:is|was|[:=])\s*\S+|\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{20,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/i;
const PAST_CHAT_CUE = /\b(?:remember|recall|previous(?:ly)?|earlier|last\s+(?:time|chat|conversation)|before\s+we|we\s+(?:talked|discussed|said)|what\s+did\s+(?:i|we|you)|where\s+(?:did|does|was|were|i|we|he|she|it|they)|you\s+(?:said|told\s+me))\b/i;
const SEARCH_STOPWORDS = new Set([
  "about", "after", "again", "and", "are", "but", "did", "does", "for", "from",
  "have", "he", "her", "here", "him", "his", "how", "i", "into", "is", "it", "me",
  "my", "she", "that", "the", "then", "there", "they", "this", "was", "we",
  "what", "when", "where", "which", "who", "with", "would", "you",
]);

export function getPabloHistorySearchTerms(query: string): string[] {
  const terms = query.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const unique = new Set<string>();
  for (const term of terms) {
    if (SEARCH_STOPWORDS.has(term)) continue;
    unique.add(term);
    const stem = term.endsWith("ies")
      ? `${term.slice(0, -3)}y`
      : term.endsWith("es")
        ? term.slice(0, -2)
        : term.endsWith("s")
          ? term.slice(0, -1)
          : "";
    if (stem.length >= 3) unique.add(stem);
    if (unique.size >= 6) break;
  }
  return [...unique];
}

export function shouldSearchPabloHistory(query: string): boolean {
  return PAST_CHAT_CUE.test(query) && getPabloHistorySearchTerms(query).length > 0;
}

export function isSensitivePabloMemory(content: string): boolean {
  return SECRET_LIKE_TEXT.test(content);
}

export async function getPabloChatMemoryContext(_userId: string, _query = ""): Promise<string> {
  // Stored memories and chat history remain available to the user but are not
  // decrypted into prompts because they may contain personal data.
  return "";
}

export async function savePabloChatMemories(
  userId: string,
  candidates: PabloMemoryCandidate[],
): Promise<number> {
  const cleaned = candidates
    .filter((candidate) =>
      candidate.content.trim() &&
      candidate.content.length <= 500 &&
      !isSensitivePabloMemory(candidate.content),
    )
    .slice(0, 3);
  if (!cleaned.length) return 0;

  return db.transaction(async (tx) => {
    // Serialize with the privacy toggle so an in-flight chat cannot recreate
    // direct-chat memory after the user has enabled privacy.
    const [user] = await tx
      .select({ pabloPrivacyMode: usersTable.pabloPrivacyMode })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for("update")
      .limit(1);
    if (!user || user.pabloPrivacyMode) return 0;

    await tx.insert(vaultAccessEventsTable).values({
      ownerUserId: userId,
      actorUserId: userId,
      recordType: "pablo_memory",
      action: "ai_memory_check",
    });

    const existingRows = await tx
      .select({ content: pabloMemoriesTable.content })
      .from(pabloMemoriesTable)
      .where(and(
        eq(pabloMemoriesTable.userId, userId),
        eq(pabloMemoriesTable.source, MEMORY_SOURCE),
      ));
    const seen = new Set(existingRows.map((row) =>
      decryptPabloMemory(userId, MEMORY_SOURCE, row.content).trim().toLocaleLowerCase()
    ));
    let saved = 0;

    for (const candidate of cleaned) {
      const content = candidate.content.trim();
      const normalized = content.toLocaleLowerCase();
      if (seen.has(normalized)) continue;
      const [created] = await tx.insert(pabloMemoriesTable).values({
        userId,
        kind: candidate.kind,
        content: encryptPabloMemory(userId, MEMORY_SOURCE, content),
        source: MEMORY_SOURCE,
        weight: Math.max(1, Math.min(10, Math.round(candidate.weight))),
      }).returning({ id: pabloMemoriesTable.id });
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: userId,
        actorUserId: userId,
        recordId: String(created.id),
        recordType: "pablo_memory",
        action: "ai_memory_write",
      });
      seen.add(normalized);
      saved += 1;
    }
    return saved;
  });
}
