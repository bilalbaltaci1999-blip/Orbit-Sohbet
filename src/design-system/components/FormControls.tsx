import React, { useId } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { Icon } from './Icon';

export type ControlSize = 'sm' | 'md' | 'lg';

const FIELD_HEIGHT_CLASS: Record<ControlSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[36px] text-xs px-3',
  md: 'min-h-[44px] sm:min-h-[40px] text-sm px-3',
  lg: 'min-h-[48px] text-base px-4',
};

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  error?: string;
  size?: ControlSize;
  leftIcon?: LucideIcon;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    size = 'md',
    leftIcon,
    rightElement,
    disabled,
    id,
    className = '',
    ...rest
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  const descId = hint || error ? `${inputId}-desc` : undefined;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-[var(--orb-text-muted)]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3 pointer-events-none flex items-center">
            <Icon icon={leftIcon} size="sm" tone="muted" />
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={descId}
          className={[
            'w-full rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)]',
            'placeholder:text-[var(--orb-text-subtle)] border transition-colors',
            error
              ? 'border-[var(--orb-danger-text)]'
              : 'border-[var(--orb-border-strong)] focus:border-[var(--orb-focus-ring)]',
            disabled ? 'opacity-50 cursor-not-allowed' : '',
            leftIcon ? 'pl-9' : '',
            rightElement ? 'pr-10' : '',
            FIELD_HEIGHT_CLASS[size],
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />
        {rightElement && (
          <div className="absolute right-2 flex items-center">{rightElement}</div>
        )}
      </div>
      {(error || hint) && (
        <p
          id={descId}
          role={error ? 'alert' : undefined}
          className={`text-xs ${
            error ? 'text-[var(--orb-danger-text)]' : 'text-[var(--orb-text-muted)]'
          }`}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, disabled, id, rows = 3, className = '', ...rest },
  ref
) {
  const autoId = useId();
  const textareaId = id || autoId;
  const descId = hint || error ? `${textareaId}-desc` : undefined;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-xs font-semibold text-[var(--orb-text-muted)]"
        >
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        disabled={disabled}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={descId}
        className={[
          'w-full p-3 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)]',
          'placeholder:text-[var(--orb-text-subtle)] text-sm border transition-colors resize-none',
          error
            ? 'border-[var(--orb-danger-text)]'
            : 'border-[var(--orb-border-strong)] focus:border-[var(--orb-focus-ring)]',
          disabled ? 'opacity-50 cursor-not-allowed' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      />
      {(error || hint) && (
        <p
          id={descId}
          role={error ? 'alert' : undefined}
          className={`text-xs ${
            error ? 'text-[var(--orb-danger-text)]' : 'text-[var(--orb-text-muted)]'
          }`}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
});

export interface SelectOptionItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  hint?: string;
  error?: string;
  size?: ControlSize;
  options?: SelectOptionItem[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, size = 'md', options, children, disabled, id, className = '', ...rest },
  ref
) {
  const autoId = useId();
  const selectId = id || autoId;
  const descId = hint || error ? `${selectId}-desc` : undefined;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold text-[var(--orb-text-muted)]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <select
          ref={ref}
          id={selectId}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={descId}
          className={[
            'w-full appearance-none pr-9 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)]',
            'border transition-colors',
            error
              ? 'border-[var(--orb-danger-text)]'
              : 'border-[var(--orb-border-strong)] focus:border-[var(--orb-focus-ring)]',
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
            FIELD_HEIGHT_CLASS[size],
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <span className="absolute right-3 pointer-events-none flex items-center">
          <Icon icon={ChevronDown} size="sm" tone="muted" />
        </span>
      </div>
      {(error || hint) && (
        <p
          id={descId}
          role={error ? 'alert' : undefined}
          className={`text-xs ${
            error ? 'text-[var(--orb-danger-text)]' : 'text-[var(--orb-text-muted)]'
          }`}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
});

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: React.ReactNode;
  description?: string;
  error?: string;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  {
    label,
    description,
    error,
    checked = false,
    disabled = false,
    onCheckedChange,
    onChange,
    id,
    className = '',
    ...rest
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;

  return (
    <div className={`space-y-1 ${className}`.trim()}>
      <label
        htmlFor={inputId}
        className={`min-h-[44px] flex items-start gap-3 py-2 select-none ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span className="relative flex items-center justify-center pt-0.5 shrink-0">
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            onChange={(e) => {
              onChange?.(e);
              onCheckedChange?.(e.target.checked);
            }}
            className="peer sr-only"
            {...rest}
          />
          <span
            aria-hidden="true"
            className={[
              'w-5 h-5 rounded-[var(--orb-radius-sm)] border flex items-center justify-center transition-colors',
              'peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--orb-focus-ring)] peer-focus-visible:outline-offset-2',
              checked
                ? 'bg-[var(--orb-accent)] border-[var(--orb-accent)] text-[var(--orb-text-on-accent)]'
                : error
                  ? 'bg-[var(--orb-bg-input)] border-[var(--orb-danger-text)]'
                  : 'bg-[var(--orb-bg-input)] border-[var(--orb-border-strong)]',
            ].join(' ')}
          >
            {checked && <Icon icon={Check} size="xs" strokeWidth={2.5} />}
          </span>
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium text-[var(--orb-text-primary)]">{label}</span>
          {description && (
            <span className="block text-xs text-[var(--orb-text-muted)] leading-snug">
              {description}
            </span>
          )}
        </span>
      </label>
      {error && (
        <p role="alert" className="text-xs text-[var(--orb-danger-text)] pl-8">
          {error}
        </p>
      )}
    </div>
  );
});

export interface RadioItem {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function RadioGroup({
  label,
  name,
  value,
  options,
  onChange,
  disabled = false,
  className = '',
}: {
  label?: string;
  name?: string;
  value: string;
  options: RadioItem[];
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const autoName = useId();
  const groupName = name || autoName;

  return (
    <fieldset disabled={disabled} className={`space-y-1.5 ${className}`.trim()}>
      {label && (
        <legend className="px-1 text-xs font-semibold text-[var(--orb-text-muted)] mb-1.5">
          {label}
        </legend>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        className="rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] divide-y divide-[var(--orb-divider)] overflow-hidden"
      >
        {options.map((opt) => {
          const selected = value === opt.value;
          const isOptDisabled = Boolean(disabled || opt.disabled);
          return (
            <label
              key={opt.value}
              className={`min-h-[44px] w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors ${
                isOptDisabled
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer hover:bg-[var(--orb-bg-hover)]'
              }`}
            >
              <input
                type="radio"
                name={groupName}
                value={opt.value}
                checked={selected}
                disabled={isOptDisabled}
                onChange={() => onChange(opt.value)}
                className="sr-only peer"
              />
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-medium text-[var(--orb-text-primary)]">{opt.label}</p>
                {opt.description && (
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    {opt.description}
                  </p>
                )}
              </div>
              <span
                aria-hidden="true"
                className={[
                  'w-5 h-5 rounded-[var(--orb-radius-full)] border-2 flex items-center justify-center shrink-0 transition-colors',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--orb-focus-ring)] peer-focus-visible:outline-offset-2',
                  selected
                    ? 'border-[var(--orb-accent)] bg-[var(--orb-accent)]'
                    : 'border-[var(--orb-border-strong)] bg-transparent',
                ].join(' ')}
              >
                {selected && (
                  <span className="w-2 h-2 rounded-[var(--orb-radius-full)] bg-[var(--orb-text-on-accent)]" />
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface SwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  size = 'md',
  className = '',
}: SwitchProps) {
  const trackSize = size === 'sm' ? 'w-9 h-5' : 'w-11 h-6';
  const thumbSize = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const thumbShift = size === 'sm' ? 'translate-x-4' : 'translate-x-5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={[
        'min-h-[44px] w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors',
        disabled
          ? 'opacity-50 cursor-not-allowed'
          : 'hover:bg-[var(--orb-bg-hover)] cursor-pointer',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="space-y-0.5 min-w-0">
        <span className="block text-sm font-medium text-[var(--orb-text-primary)]">{label}</span>
        {description && (
          <span className="block text-xs text-[var(--orb-text-muted)] leading-snug">
            {description}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`${trackSize} rounded-[var(--orb-radius-full)] p-0.5 transition-colors shrink-0 border ${
          checked
            ? 'bg-[var(--orb-success)] border-transparent'
            : 'bg-[var(--orb-bg-input)] border-[var(--orb-border-strong)]'
        }`}
      >
        <span
          className={`block ${thumbSize} rounded-[var(--orb-radius-full)] bg-[var(--orb-text-on-accent)] shadow-[var(--orb-shadow-1)] transition-transform ${
            checked ? thumbShift : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  valueSuffix?: string;
  disabled?: boolean;
  onChange: (next: number) => void;
  className?: string;
}

export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  valueSuffix = '',
  disabled = false,
  onChange,
  className = '',
}: SliderProps) {
  const inputId = useId();
  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return (
    <div className={`w-full space-y-2 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium">
        <label htmlFor={inputId} className="text-[var(--orb-text-primary)]">
          {label}
        </label>
        <span className="tabular-nums font-mono text-[var(--orb-text-muted)]">
          {clamped}
          {valueSuffix}
        </span>
      </div>
      <div className="min-h-[44px] sm:min-h-[24px] flex items-center">
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          disabled={disabled}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={clamped}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, var(--orb-accent) ${pct}%, var(--orb-bg-input) ${pct}%)`,
          }}
          className={`w-full h-2 rounded-[var(--orb-radius-full)] appearance-none border border-[var(--orb-border-subtle)] accent-[var(--orb-accent)] ${
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        />
      </div>
    </div>
  );
}
