// The purge tags of every page: exponentialQuery() collects the tags of each answer, exponentialHandle() writes them
// once as Cache-Tag on the page's response, so a CDN can drop exactly the pages a content change concerns. A request
// with the preview cookie gets Cache-Control: private, no-store and no tags.
import { exponentialHandle, exponentialHandleFetch } from '@exponentialcms/sveltekit';

export const handle = exponentialHandle();
export const handleFetch = exponentialHandleFetch();
