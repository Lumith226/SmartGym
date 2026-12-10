'use client';

import * as React from 'react';
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger } from './select';
import { cn } from '../../lib/utils';

export interface DropdownOption { value: string; label: string; group?: string }

interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
}

/** Dropdown on the project's Select (same look as other menus), with a native-like API. */
export function Dropdown({ options, value, defaultValue, onValueChange, placeholder, className, disabled, id, name, required, ariaLabel, ariaDescribedBy }: DropdownProps) {
  const [inner, setInner] = React.useState(defaultValue ?? '');
  const current = value !== undefined ? value : inner;
  const selected = options.find(o => o.value === current);
  const groups: Array<string | undefined> = [];
  for (const o of options) if (!groups.includes(o.group)) groups.push(o.group);
  return (
    <>
      {name && <input type="hidden" name={name} value={current} required={required} />}
      <Select value={current} disabled={disabled} onValueChange={v => { setInner(v); onValueChange?.(v); }}>
        <SelectTrigger id={id} aria-label={ariaLabel} aria-describedby={ariaDescribedBy} className={cn('w-full min-h-11 h-11', className)}>
          <span className={cn('truncate', !selected?.label && 'text-muted-foreground')}>{selected?.label || placeholder || ''}</span>
        </SelectTrigger>
        <SelectContent className="max-h-72 min-w-[var(--radix-dropdown-menu-trigger-width)]">
          {groups.map(g => (
            <React.Fragment key={g ?? '_'}>
              {g && <SelectLabel>{g}</SelectLabel>}
              {options.filter(o => o.group === g).map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </React.Fragment>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
