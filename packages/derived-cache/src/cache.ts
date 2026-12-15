// The shared derived-data cache (derived-cache service): reads straight from the public bucket;
// uploads need the person's own upload key (kept in localStorage).
import { Resource } from "@figlets/core";
import {
  DerivedCacheClient, DEFAULT_API_URL, getStoredUploadKey, setStoredUploadKey, setPrefix, type FileInput, type KeyInfo,
} from "./derived-cache-client";

export { setPrefix, getStoredUploadKey, setStoredUploadKey, type KeyInfo };
export const cache = new DerivedCacheClient({ apiUrl: DEFAULT_API_URL, uploadKey: getStoredUploadKey });

/** Uploading a computed set, as a Resource so the loading panel shows its progress. */
export class UploadTask extends Resource {
  committedBase: string | null = null;
  constructor(id: string, label: string, private prefix: string, private files: FileInput) { super(id, label, "cache"); }
  protected async doLoad() {
    const st = await cache.uploadSet(this.prefix, this.files, {
      onProgress: (p) => this.setState({ progress: p.totalBytes ? p.bytesUploaded / p.totalBytes : 0 }),
    });
    this.committedBase = st.baseUrl ?? null;
  }
}
