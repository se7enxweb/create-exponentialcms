// Leaves the preview: both cookies removed, back to the page (a path of this site only).
import { createPreviewExitHandler } from '@exponentialcms/client';
import { PREVIEW_SIGNATURE_COOKIE } from '../../exponential/preview';

const exit = createPreviewExitHandler();

export default defineEventHandler((event) => {
  const response = exit(toWebRequest(event));
  response.headers.append('Set-Cookie', `${PREVIEW_SIGNATURE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return response;
});
