// The content of a page: name, image, rich text and the list of children. A server component: RichText and ExpImage
// come from @exponentialcms/react/server, the entry that is safe in React Server Components (no context, no hooks),
// so no JavaScript of this view reaches the browser.
import Link from 'next/link';
import { ExpImage, RichText } from '@exponentialcms/react/server';
import { IMAGE_ALIAS, pathOf, SRCSET_ALIASES, type Page } from './content';
// @exp-if commerce
import { ExpPrice } from './price-view';
// @exp-endif
// @exp-if forms
import { Suspense } from 'react';
import { FormStatusView } from './form-status';
import { formForPage } from './forms';
import { formsEnv } from './forms-env';
// @exp-endif

export function ContentView({ page, draft, path }: { page: Page; draft: boolean; path: string }) {
  const image = page.file ?? page.picture?.file ?? null;
  const body = page.body ?? page.description;
  return (
    <main>
      {draft && (
        <p className="preview">
          A preview of a draft. <a href={`/api/preview/exit?to=${encodeURIComponent(path)}`}>Leave the preview</a>
        </p>
      )}
      <h1>{page.title || page.name}</h1>
      {/* a safe src, width, height and a srcset of the aliases asked for; nothing for an unsafe address */}
      <ExpImage image={image} alias={IMAGE_ALIAS} srcSetAliases={SRCSET_ALIASES} sizes="(min-width: 800px) 800px, 100vw" alt={page.name} loading="eager" />
      {/* React elements from the parsed rich text: every text escaped, only safe link addresses */}
      {page.intro?.xml && (
        <div className="intro">
          <RichText xml={page.intro.xml} headingOffset={1} />
        </div>
      )}
      {body?.xml && (
        <div className="body">
          <RichText xml={body.xml} headingOffset={1} />
        </div>
      )}
      {page.children.nodes.length > 0 && (
        <ul>
          {page.children.nodes.map((child) => {
            const href = pathOf(child);
            return <li key={child.id}>{href ? <Link href={href}>{child.name}</Link> : child.name}</li>;
          })}
        </ul>
      )}
      {/* @exp-if commerce */}
      <ExpPrice page={page} />
      {/* @exp-endif */}
      {/* @exp-if forms */}
      <ExpForm page={page} path={path} />
      {/* @exp-endif */}
    </main>
  );
}
// @exp-if forms

/**
 * The form of a page (--forms), an async server component: only on pages of EXPONENTIAL_FORM_CLASSES and only when the
 * site's definition says apiSubmittable; only the fields the definition lists. It is cached with the page: the CSRF
 * token is bound to the form, not to a visitor or a time. The status of a submission is read in the browser.
 */
async function ExpForm({ page, path }: { page: Page; path: string }) {
  const form = await formForPage(formsEnv(), page.classIdentifier, path);
  if (!form) return null;
  return (
    <section id="exp-form" className="exp-form" data-exp-form={form.nodeId}>
      <Suspense fallback={null}>
        <FormStatusView />
      </Suspense>
      <form method="post" action={form.action}>
        <input type="hidden" name="exp_token" value={form.token} />
        <input type="hidden" name="exp_return" value={form.returnTo} />
        {form.fields.map((f) => (
          <p key={f.identifier}>
            <label htmlFor={`exp-form-${f.identifier}`}>
              {f.label}
              {f.required ? ' *' : ''}
            </label>
            {f.kind === 'textarea' ? (
              <textarea id={`exp-form-${f.identifier}`} name={f.identifier} required={f.required} />
            ) : f.kind === 'select' ? (
              <select id={`exp-form-${f.identifier}`} name={f.identifier} required={f.required}>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.inputType === 'checkbox' ? (
              <input id={`exp-form-${f.identifier}`} type="checkbox" name={f.identifier} value="1" />
            ) : (
              <input id={`exp-form-${f.identifier}`} type={f.inputType} name={f.identifier} required={f.required} />
            )}
          </p>
        ))}
        {/* a honeypot: people never see it, a bot that fills it is answered "sent" and nothing is sent */}
        <div hidden aria-hidden="true">
          <label>
            Website <input type="text" name={form.honeypot} tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <button type="submit">Send</button>
      </form>
    </section>
  );
}
// @exp-endif
