<script lang="ts">
  // The form of a page (--forms): prepared on the server by +page.server.ts (only on pages of the form classes, only
  // when the site's definition says apiSubmittable, only the fields it lists), posted to /api/exp-form. The status of a
  // submission comes from the query of the page the route sent the browser back to: fixed messages, never a value.
  import { page } from '$app/state';
  import { formStatus, type RenderedForm } from './exponential/form-view';

  let { form }: { form: RenderedForm } = $props();
  const status = $derived(formStatus(page.url.searchParams));
</script>

<section id="exp-form" class="exp-form" data-exp-form={form.nodeId}>
  {#if status}
    <div class="exp-form-status exp-form-{status.state}" role={status.state === 'sent' ? 'status' : 'alert'} data-exp-form-status={status.state}>
      <p>{status.message}</p>
      {#if status.fields.length > 0}
        <ul>
          {#each status.fields as f (f.identifier)}
            <li data-exp-field-error="{f.identifier}:{f.code}">{f.identifier}: {f.message}</li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
  <form method="post" action={form.action} data-sveltekit-reload>
    <input type="hidden" name="exp_token" value={form.token} />
    <input type="hidden" name="exp_return" value={form.returnTo} />
    {#each form.fields as f (f.identifier)}
      <p>
        <label for="exp-form-{f.identifier}">{f.label}{f.required ? ' *' : ''}</label>
        {#if f.kind === 'textarea'}
          <textarea id="exp-form-{f.identifier}" name={f.identifier} required={f.required}></textarea>
        {:else if f.kind === 'select'}
          <select id="exp-form-{f.identifier}" name={f.identifier} required={f.required}>
            {#each f.options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
          </select>
        {:else if f.inputType === 'checkbox'}
          <input id="exp-form-{f.identifier}" type="checkbox" name={f.identifier} value="1" />
        {:else}
          <input id="exp-form-{f.identifier}" type={f.inputType} name={f.identifier} required={f.required} />
        {/if}
      </p>
    {/each}
    <!-- a honeypot: people never see it, a bot that fills it is answered "sent" and nothing is sent -->
    <div hidden aria-hidden="true">
      <label>Website <input type="text" name={form.honeypot} tabindex="-1" autocomplete="off" /></label>
    </div>
    <button type="submit">Send</button>
  </form>
</section>
