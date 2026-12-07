'use client';

import { useEffect } from 'react';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The browser's own form check messages follow the browser language; this gives them in Vietnamese. */
function message(el: Field) {
  const v = el.validity;
  if (v.valueMissing) {
    if (el instanceof HTMLSelectElement) return 'Hãy chọn một mục trong danh sách.';
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return 'Hãy chọn mục này để tiếp tục.';
    return 'Hãy điền thông tin này.';
  }
  if (v.badInput) return 'Hãy nhập một số hợp lệ.';
  if (v.typeMismatch) {
    if (el.type === 'email') return 'Email chưa đúng định dạng, ví dụ ten@email.com.';
    if (el.type === 'url') return 'Hãy nhập một đường dẫn hợp lệ.';
    return 'Giá trị chưa đúng định dạng.';
  }
  if (el instanceof HTMLInputElement) {
    const show = (value: string) => value.replace('.', ',');
    if (v.rangeUnderflow) return `Giá trị phải từ ${show(el.min)} trở lên.`;
    if (v.rangeOverflow) return `Giá trị không được lớn hơn ${show(el.max)}.`;
    if (v.stepMismatch) return 'Giá trị chưa đúng bước cho phép.';
  }
  if (!(el instanceof HTMLSelectElement)) {
    if (v.tooShort) return `Cần ít nhất ${el.minLength} ký tự (hiện có ${el.value.length}).`;
    if (v.tooLong) return `Tối đa ${el.maxLength} ký tự.`;
  }
  if (v.patternMismatch) return el.title || 'Giá trị chưa đúng định dạng yêu cầu.';
  return '';
}

const isField = (target: EventTarget | null): target is Field =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;

export function ViValidation() {
  useEffect(() => {
    const onInvalid = (event: Event) => {
      const el = event.target;
      if (!isField(el)) return;
      // A message the page set itself stays; only the browser's own ones are replaced.
      if (el.validity.customError && el.dataset.viValidation !== '1') return;
      el.setCustomValidity('');
      const text = message(el);
      if (text) { el.setCustomValidity(text); el.dataset.viValidation = '1'; }
    };
    const onEdit = (event: Event) => {
      const el = event.target;
      if (isField(el) && el.dataset.viValidation === '1') { el.setCustomValidity(''); delete el.dataset.viValidation; }
    };
    // Before a submit is checked, drop messages from an earlier attempt: the value may have been set by code.
    const reset = (form: HTMLFormElement | null | undefined) => {
      form?.querySelectorAll<Field>('[data-vi-validation="1"]').forEach(el => { el.setCustomValidity(''); delete el.dataset.viValidation; });
    };
    const onClick = (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest?.('button, input[type="submit"]');
      if (button instanceof HTMLButtonElement || button instanceof HTMLInputElement) reset(button.form);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Enter' && isField(event.target)) reset(event.target.form); };
    document.addEventListener('invalid', onInvalid, true);
    document.addEventListener('input', onEdit, true);
    document.addEventListener('change', onEdit, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('invalid', onInvalid, true);
      document.removeEventListener('input', onEdit, true);
      document.removeEventListener('change', onEdit, true);
    };
  }, []);
  return null;
}
