// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {
    interface Locals {
      /** The purge tags of the queries of a request (filled by exponentialQuery, written by exponentialHandle). */
      exponentialCacheTags?: Set<string>;
    }
  }
}

export {};
