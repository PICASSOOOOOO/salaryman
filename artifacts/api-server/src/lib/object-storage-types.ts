import type { Readable } from "node:stream";

export interface StoredObjectMetadata {
  contentType?: string;
  size?: number | string;
  cacheControl?: string;
  metadata?: Record<string, string | undefined>;
}

export interface StoredObjectFile {
  readonly name: string;
  readonly bucket: { readonly name: string };
  exists(): Promise<[boolean]>;
  getMetadata(): Promise<[StoredObjectMetadata]>;
  setMetadata(options: { metadata: Record<string, string> }): Promise<unknown>;
  createReadStream(options?: { start?: number; end?: number }): Readable;
  download(): Promise<[Buffer]>;
  save(
    data: Buffer | Uint8Array | string,
    options?: { contentType?: string; cacheControl?: string; resumable?: boolean },
  ): Promise<unknown>;
  copy(destination: StoredObjectFile): Promise<unknown>;
  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown>;
}
