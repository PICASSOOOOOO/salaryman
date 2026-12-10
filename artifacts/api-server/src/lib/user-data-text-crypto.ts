import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";

export type StoredTextResult = {
  text: string;
  needsReEncryption: boolean;
};

export function encryptStoredUserText(text: string, context: string): string {
  return encryptAppData(text, context);
}

export function decryptStoredUserText(stored: string, context: string): StoredTextResult {
  if (!stored.startsWith("app:")) {
    return { text: stored, needsReEncryption: true };
  }
  if (!isAppDataEnvelope(stored)) {
    throw new Error("Stored user text has an invalid encrypted format");
  }
  const result = decryptAppData(stored, context);
  return { text: result.plaintext, needsReEncryption: result.needsReEncryption };
}

export const chatMessageCryptoContext = (channelId: number) => `chat-message:${channelId}`;
export const userMemoryCryptoContext = (userId: string) => `pablo-user-memory:${userId}`;
export const pabloMemoryCryptoContext = (userId: string, source: string) =>
  `pablo-memory:${userId}:${source}`;

export const encryptChatMessage = (channelId: number, text: string) =>
  encryptStoredUserText(text, chatMessageCryptoContext(channelId));

export const decryptChatMessage = (channelId: number, stored: string) =>
  decryptStoredUserText(stored, chatMessageCryptoContext(channelId)).text;

export const encryptUserMemory = (userId: string, text: string) =>
  encryptStoredUserText(text, userMemoryCryptoContext(userId));

export const decryptUserMemory = (userId: string, stored: string) =>
  decryptStoredUserText(stored, userMemoryCryptoContext(userId)).text;

export const encryptPabloMemory = (userId: string, source: string, text: string) =>
  encryptStoredUserText(text, pabloMemoryCryptoContext(userId, source));

export const decryptPabloMemory = (userId: string, source: string, stored: string) =>
  decryptStoredUserText(stored, pabloMemoryCryptoContext(userId, source)).text;
