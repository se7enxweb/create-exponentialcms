// The content collection `section`: the content below one node of the site (EXPONENTIAL_SECTION_ID, default 2, the
// front page), read by @exponentialcms/astro's loader when the site is built. /archive lists it. The loader reads
// every page of the list with cursors (50 a page: the API limits the cost of a query); a walk that does not reach
// the end throws and deletes nothing.
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { EXPONENTIAL_SECTION_ID } from 'astro:env/server';
import { exponentialLoader } from '@exponentialcms/astro';
import { exponentialOrUndefined } from './exponential/client';

const client = exponentialOrUndefined();

const section = defineCollection({
  loader: client
    ? exponentialLoader({ client, parentId: EXPONENTIAL_SECTION_ID ?? 2, selection: 'name classIdentifier urlAlias', pageSize: 50 })
    : { name: 'exponential', load: async ({ logger }) => logger.warn('EXPONENTIAL_URL is not set: the section collection stays empty') },
  schema: z.object({
    id: z.number(),
    name: z.string(),
    classIdentifier: z.string(),
    urlAlias: z.string().nullable(),
  }),
});

export const collections = { section };
