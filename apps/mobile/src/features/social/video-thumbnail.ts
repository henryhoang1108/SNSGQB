import { useEffect, useState } from "react";

// One frame per video URL, made on the device when the server sent no thumbnail.
const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

function makeThumbnail(url: string): Promise<string | null> {
  const known = cache.get(url); if (known !== undefined) return Promise.resolve(known);
  const running = pending.get(url); if (running) return running;
  const job = import("expo-video-thumbnails")
    .then(module => module.getThumbnailAsync(url, { time: 1000, quality: 0.6 }))
    .then(result => result.uri, () => null)
    .then(uri => { cache.set(url, uri); pending.delete(url); return uri; });
  pending.set(url, job); return job;
}

/** Local preview frame for a video, or null while unknown / when disabled or it cannot be made. */
export function useVideoThumbnail(url: string | null | undefined, enabled: boolean) {
  const [uri, setUri] = useState<string | null>(() => (url ? cache.get(url) ?? null : null));
  useEffect(() => {
    if (!url || !enabled) { setUri(null); return; }
    let live = true; setUri(cache.get(url) ?? null);
    void makeThumbnail(url).then(value => { if (live) setUri(value); });
    return () => { live = false; };
  }, [url, enabled]);
  return uri;
}
