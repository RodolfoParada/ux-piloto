import { el } from './dom.js';

export function openDialog({ title, message = '', fields = [], submitLabel = 'Aceptar', cancelLabel = 'Cancelar', danger = false }) {
  const dialog = document.getElementById('app-dialog');
  const form = el('form', { class: 'dialog-form', method: 'dialog' });
  const inputs = fields.map((field) => {
    const input = field.multiline
      ? el('textarea', { name: field.name, rows: 3, placeholder: field.placeholder, text: field.value || '' })
      : el('input', { name: field.name, type: 'text', value: field.value || '', placeholder: field.placeholder, required: field.required });
    return el('label', { class: 'field' }, [el('span', { class: 'field-label', text: field.label }), input]);
  });

  form.append(
    el('h2', { class: 'dialog-title', text: title }),
    message ? el('p', { class: 'dialog-message', text: message }) : null,
    ...inputs,
    el('div', { class: 'dialog-actions' }, [
      el('button', { type: 'button', class: 'btn btn-ghost', text: cancelLabel, onclick: () => dialog.close('cancel') }),
      el('button', { type: 'submit', class: danger ? 'btn btn-danger' : 'btn btn-primary', text: submitLabel }),
    ])
  );

  dialog.replaceChildren(form);
  dialog.showModal();
  const firstInput = form.querySelector('input, textarea');
  if (firstInput) firstInput.focus();

  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        if (dialog.returnValue !== 'submit') {
          resolve(null);
          return;
        }
        const values = Object.fromEntries(fields.map((field, index) => [field.name, inputs[index].querySelector('input, textarea').value.trim()]));
        resolve(values);
      },
      { once: true }
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      dialog.returnValue = 'submit';
      dialog.close('submit');
    });
  });
}

export function confirmAction({ title, message, confirmLabel, danger = true }) {
  return openDialog({ title, message, submitLabel: confirmLabel, danger }).then((result) => result !== null);
}
