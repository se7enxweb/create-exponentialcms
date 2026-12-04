// Leaves the preview: the cookie removed, back to the page (a path of this site only).
import { createPreviewExitHandler } from '@exponentialcms/client';

const exit = createPreviewExitHandler();

export default defineEventHandler((event) => exit(toWebRequest(event)));
