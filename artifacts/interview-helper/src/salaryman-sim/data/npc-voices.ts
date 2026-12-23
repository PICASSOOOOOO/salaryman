/**
 * Real voices for the people who matter (user, Dec 19: "voice characters should be assigned from ElevenLabs for in-office
 * automation NPCs and major NPCs in the world"). Each one gets an ElevenLabs voice from the premade set the app already
 * uses (`/api/tts` with a voiceId). Major NPCs have a fixed voice; office staff made for a player (secretaries, trainees)
 * get one picked from their own id, so the same person always sounds the same. Everyone else keeps the murmur.
 */
export const VOICE_BANK: ReadonlyArray<{ id: string; name: string; sex: "F" | "M"; note: string }> = [
  { id: "EXAVITQu4vr4xnSDxMAi", name: "Sarah", sex: "F", note: "young American" },
  { id: "LcfcDJNUP1GQjkzn1xUU", name: "Emily", sex: "F", note: "calm" },
  { id: "MF3mGyEYCl7XYWbV9V6O", name: "Elli", sex: "F", note: "emotional" },
  { id: "ThT5KcBeYPX3keUQqHPh", name: "Dorothy", sex: "F", note: "British, pleasant" },
  { id: "XrExE9yKIg1WjnnlVkGX", name: "Matilda", sex: "F", note: "friendly" },
  { id: "jsCqWAovK2LkecY7zXl4", name: "Freya", sex: "F", note: "young American" },
  { id: "oWAxZDx7w5VEj9dCyTzz", name: "Grace", sex: "F", note: "Southern" },
  { id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily", sex: "F", note: "British, calm" },
  { id: "pMsXgVXv3BLzUgSXRplE", name: "Serena", sex: "F", note: "pleasant" },
  { id: "GBv7mTt0atIp3Br8iCZE", name: "Thomas", sex: "M", note: "calm" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", name: "Liam", sex: "M", note: "articulate" },
  { id: "CYw3kZ02Hs0563khs1Fj", name: "Dave", sex: "M", note: "British, casual" },
  { id: "IKne3meq5aSn9XLyUdCD", name: "Charlie", sex: "M", note: "Australian" },
  { id: "SOYHLrjzK2X1ezoPC6cr", name: "Harry", sex: "M", note: "anxious" },
  { id: "VR6AewLTigWG4xSOukaG", name: "Arnold", sex: "M", note: "crisp" },
  { id: "onwK4e9ZLuTAKqWW03F9", name: "Daniel", sex: "M", note: "British, news" },
];
/** Major NPCs, by portrait id: fixed voices. */
export const MAJOR_VOICES: Record<string, string> = {
  Judge: "onwK4e9ZLuTAKqWW03F9", // Daniel: SHADOW COURT's judge, a machine with a newsreader's calm
  Reception: "XrExE9yKIg1WjnnlVkGX", // Matilda: the lobby front desk
  Security: "pNInz6obpgDQGcFmaJgB", // Adam: deep, firm
  Collector: "N2lVS1w4EtoT3dr4eOWO", // Callum: hoarse Banco Ombra agent
  Yakuza: "nPczCjzI2devNBz1zQrb", // Brian: the family's men
  Dancer: "IKne3meq5aSn9XLyUdCD", // Charlie: Toru, easygoing
  Mechanic: "21m00Tcm4TlvDq8ikWAM", // Rachel: the replicant mechanic, cool
  "Dealer-ROOK": "pqHfZKP75CvOlQylNhV4", // Bill: gruff
  "Dealer-VESPER": "XB0fDUnXU5powFXDhCwa", // Charlotte
  "Dealer-TALLY": "Zlb1dXrM653N07WRdFW3", // Joseph: British
  "Dealer-MOTH": "g5CIjZEefAph4nQFvHAz", // Ethan: whisper
};
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
/** The voice for a portrait id, or null for people who murmur. */
export function voiceFor(portraitId: string | undefined): string | null {
  if (!portraitId) return null;
  if (MAJOR_VOICES[portraitId]) return MAJOR_VOICES[portraitId];
  if (portraitId.startsWith("sec-")) return VOICE_BANK[hash(portraitId) % VOICE_BANK.length].id;
  return null;
}
