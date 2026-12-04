// Leaves the preview: the cookie removed, back to the page (a path of this site only).
import { createPreviewExitHandler } from '@exponentialcms/client';
import type { RequestHandler } from './$types';

const exit = createPreviewExitHandler();

export const GET: RequestHandler = ({ request }) => exit(request);
