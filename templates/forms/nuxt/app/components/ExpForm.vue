<script setup lang="ts">
// The form of a page (--forms): asked from this app's /api/exp-form-definition (only on pages of the form classes, only
// when the site's definition says apiSubmittable, only the fields it lists), posted to /api/exp-form. The status of a
// submission comes from the query of the page the route sent the browser back to: fixed messages, never a value.
import { formStatus, type RenderedForm } from '#shared/exponential/form-view';

const props = defineProps<{ classIdentifier: string; path: string }>();
const { data: form } = await useFetch<RenderedForm | null>('/api/exp-form-definition', {
  key: `exp-form:${props.path}`,
  query: { class: props.classIdentifier, path: props.path },
});
const route = useRoute();
const status = computed(() => {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(route.query)) if (typeof value === 'string') search.set(name, value);
  return formStatus(search);
});
</script>

<template>
  <section v-if="form" id="exp-form" class="exp-form" :data-exp-form="form.nodeId">
    <div v-if="status" :class="`exp-form-status exp-form-${status.state}`" :role="status.state === 'sent' ? 'status' : 'alert'" :data-exp-form-status="status.state">
      <p>{{ status.message }}</p>
      <ul v-if="status.fields.length > 0">
        <li v-for="f in status.fields" :key="f.identifier" :data-exp-field-error="`${f.identifier}:${f.code}`">{{ f.identifier }}: {{ f.message }}</li>
      </ul>
    </div>
    <form method="post" :action="form.action">
      <input type="hidden" name="exp_token" :value="form.token">
      <input type="hidden" name="exp_return" :value="form.returnTo">
      <p v-for="f in form.fields" :key="f.identifier">
        <label :for="`exp-form-${f.identifier}`">{{ f.label }}{{ f.required ? ' *' : '' }}</label>
        <textarea v-if="f.kind === 'textarea'" :id="`exp-form-${f.identifier}`" :name="f.identifier" :required="f.required" />
        <select v-else-if="f.kind === 'select'" :id="`exp-form-${f.identifier}`" :name="f.identifier" :required="f.required">
          <option v-for="o in f.options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <input v-else-if="f.inputType === 'checkbox'" :id="`exp-form-${f.identifier}`" type="checkbox" :name="f.identifier" value="1">
        <input v-else :id="`exp-form-${f.identifier}`" :type="f.inputType" :name="f.identifier" :required="f.required">
      </p>
      <!-- a honeypot: people never see it, a bot that fills it is answered "sent" and nothing is sent -->
      <div hidden aria-hidden="true">
        <label>Website <input type="text" :name="form.honeypot" tabindex="-1" autocomplete="off"></label>
      </div>
      <button type="submit">Send</button>
    </form>
  </section>
</template>
