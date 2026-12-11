import { ObjectStorageService } from "../lib/objectStorage";
import path from "node:path";
import { readFile } from "node:fs/promises";

const storage = new ObjectStorageService();
for (const [source, name, contentType] of [
  ["godot-gameplay-lobby.webm", "godot-gameplay-lobby-20261114.webm", "video/webm"],
  ["godot-gameplay-lobby.mp4", "godot-gameplay-lobby-20261114.mp4", "video/mp4"],
  ["godot-gameplay-lobby.jpg", "godot-gameplay-lobby-20261114.jpg", "image/jpeg"],
  ["godot-gameplay-temple.webm", "godot-gameplay-temple-20261114.webm", "video/webm"],
  ["godot-gameplay-temple.mp4", "godot-gameplay-temple-20261114.mp4", "video/mp4"],
  ["godot-gameplay-temple.jpg", "godot-gameplay-temple-20261114.jpg", "image/jpeg"],
]) {
  const file = await readFile(path.resolve("../../generated-artifacts", source));
  await storage.uploadPublicBuffer(`desktop/${name}`, file, contentType);
  console.log(`/api/storage/public-objects/desktop/${name}`);
}
