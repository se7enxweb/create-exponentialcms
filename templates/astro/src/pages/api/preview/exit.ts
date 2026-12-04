// Leaves the preview: the cookie removed, back to the page (a path of this site only).
import type { APIRoute } from 'astro';
import { createPreviewExitHandler } from '@exponentialcms/client';

export const prerender = false;

const exit = createPreviewExitHandler();

export const GET: APIRoute = ({ request }) => exit(request);
