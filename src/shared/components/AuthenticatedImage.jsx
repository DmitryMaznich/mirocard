import { useEffect, useRef, useState } from "react";
import { getApiToken } from "@/core/api";

// GET /api/photos/:hash now requires an authenticated request (closing what
// used to be fully anonymous access to uploaded child/close-adult photos --
// see backend/server.mjs's handleGetPhoto). A plain <img src="..."> can
// never attach a custom Authorization header, so anything that used to
// render a stored photo URL directly needs to go through this instead: it
// fetches the bytes with the auth header and hands <img> a local blob: URL.
// Any src that isn't a /photos/ URL (a data: URL from a fresh unsaved
// upload, a bundled asset path) is passed through unchanged -- this is a
// drop-in replacement for <img>, not a photos-only component.
export default function AuthenticatedImage({ src, alt = "", ...rest }) {
  const isPhotoUrl = Boolean(src) && src.includes("/photos/");
  const [blobSrc, setBlobSrc] = useState(null);
  // The blob: URL on screen, revoked only once replaced or on unmount — never
  // while the <img> still shows it (a dead URL = a broken photo and
  // net::ERR_FILE_NOT_FOUND each time a sync swapped the photo reference).
  const shownUrl = useRef(null);
  useEffect(() => () => { if (shownUrl.current) URL.revokeObjectURL(shownUrl.current); }, []);

  useEffect(() => {
    if (!isPhotoUrl) return undefined;

    let cancelled = false;
    const token = getApiToken();

    fetch(src, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((blob) => {
        if (cancelled) return;
        const previous = shownUrl.current;
        shownUrl.current = URL.createObjectURL(blob);
        setBlobSrc(shownUrl.current);
        if (previous) URL.revokeObjectURL(previous);
      })
      .catch(() => { if (!cancelled) setBlobSrc(null); });

    return () => { cancelled = true; };
  }, [src, isPhotoUrl]);

  const resolvedSrc = isPhotoUrl ? blobSrc : (src ?? null);
  if (!resolvedSrc) return null;
  return <img src={resolvedSrc} alt={alt} {...rest} />;
}
