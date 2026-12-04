<script lang="ts">
  // The content of a page: name, image, rich text and the list of children.
  import type { PageView } from './exponential/view';

  let { page, draft, path }: { page: PageView; draft: boolean; path: string } = $props();
</script>

<main>
  {#if draft}
    <p class="preview">A preview of a draft. <a href="/api/preview/exit?to={encodeURIComponent(path)}" data-sveltekit-reload>Leave the preview</a></p>
  {/if}
  <h1>{page.title}</h1>
  {#if page.image}
    <img
      src={page.image.src}
      alt={page.image.alt}
      width={page.image.width}
      height={page.image.height}
      srcset={page.image.srcset}
      sizes={page.image.sizes}
    />
  {/if}
  <!-- escaped by @exponentialcms/richtext on the server: every text and attribute, only safe links -->
  {#if page.introHtml}<div class="intro">{@html page.introHtml}</div>{/if}
  {#if page.bodyHtml}<div class="body">{@html page.bodyHtml}</div>{/if}
  {#if page.children.length > 0}
    <ul>
      {#each page.children as child (child.id)}
        <li>{#if child.href}<a href={child.href}>{child.name}</a>{:else}{child.name}{/if}</li>
      {/each}
    </ul>
  {/if}
</main>
