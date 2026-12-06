import { isSafePublicUrl } from '@innovanta/validators';

/**
 * Validate user-supplied external URLs so only public http(s) links are rendered.
 */
export function safeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || !isSafePublicUrl(trimmed)) return null;
  try {
    return new URL(trimmed).toString();
  } catch {
    return null;
  }
}
