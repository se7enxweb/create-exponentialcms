// GET /api/exp-price?class=<class identifier>&id=<content id> (--commerce): the list price of a product page and the
// CSRF token of its "add to basket" form (bound to the product), or null. Anonymous: the same for every visitor, so
// Nitro keeps the answer for five minutes per product (the basket always re-prices).
import { commerceEnv } from '../exponential/commerce-env';
import { priceForPage } from '../exponential/commerce';
import type { ProductPriceView } from '../../shared/exponential/commerce-view';

function params(event: Parameters<Parameters<typeof defineCachedEventHandler>[0]>[0]): { classIdentifier: string; contentId: number } {
  const query = getQuery(event);
  const id = typeof query['id'] === 'string' && /^[1-9][0-9]{0,9}$/.test(query['id']) ? Number(query['id']) : 0;
  return { classIdentifier: typeof query['class'] === 'string' ? query['class'] : '', contentId: id };
}

export default defineCachedEventHandler(
  async (event): Promise<ProductPriceView | null> => {
    const { classIdentifier, contentId } = params(event);
    if (!classIdentifier || !contentId) return null;
    return priceForPage(commerceEnv(), classIdentifier, contentId);
  },
  { name: 'exp-price', maxAge: 300, getKey: (event) => { const { classIdentifier, contentId } = params(event); return `${classIdentifier}|${contentId}`; } },
);
