'use client';
// The status of the last submission of a form (--forms), from the query of the page the form route sent the browser
// back to. A client component: the page itself is cached once for every visitor, so the query is read in the browser.
// It shows fixed messages and the codes of the fields, never a value.
import { useSearchParams } from 'next/navigation';
import { formStatus } from './form-view';

export function FormStatusView() {
  const status = formStatus(new URLSearchParams(useSearchParams().toString()));
  if (!status) return null;
  return (
    <div className={`exp-form-status exp-form-${status.state}`} role={status.state === 'sent' ? 'status' : 'alert'} data-exp-form-status={status.state}>
      <p>{status.message}</p>
      {status.fields.length > 0 && (
        <ul>
          {status.fields.map((f) => (
            <li key={f.identifier} data-exp-field-error={`${f.identifier}:${f.code}`}>
              {f.identifier}: {f.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
