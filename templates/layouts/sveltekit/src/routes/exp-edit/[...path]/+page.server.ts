// The layout of the live edit page, read fresh for every request (src/hooks.server.ts lets signed-in editors in only
// and makes the answer private, no-store).
import { error } from '@sveltejs/kit';
import { exponential } from '../../../lib/exponential/client';
import { aliasOf } from '../../../lib/exponential/content';
import { loadLayout } from '../../../lib/exponential/layout';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const alias = aliasOf(event.params.path);
  if (alias === null) error(404, 'Not found');
  const { layout } = await loadLayout(exponential(), alias);
  return { layout, path: `/${alias.split('/').filter(Boolean).map(encodeURIComponent).join('/')}` };
};
