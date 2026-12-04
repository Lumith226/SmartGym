export type AccountField = {
  name: string; label: string; type?: string; minLength?: number; maxLength?: number;
};

export function fieldError(field: AccountField, value: string): string {
  if (!value.trim()) return `Vui lòng nhập ${field.label.toLocaleLowerCase('vi')}.`;
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Email chưa đúng định dạng. Ví dụ: ten@gmail.com.';
  if (field.minLength && value.length < field.minLength) return `${field.label} phải có ít nhất ${field.minLength} ký tự.`;
  if (field.maxLength && value.length > field.maxLength) return `${field.label} không được vượt quá ${field.maxLength} ký tự.`;
  return '';
}
