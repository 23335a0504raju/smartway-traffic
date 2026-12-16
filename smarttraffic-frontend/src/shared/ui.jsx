/* eslint-disable react-refresh/only-export-components */
/* Shared UI building blocks. Every page is composed from these. */
import { useEffect, useState } from 'react';
import { FiChevronLeft, FiChevronRight, FiLoader, FiX } from 'react-icons/fi';

const cx = (...parts) => parts.filter(Boolean).join(' ');

const variants = {
    primary: 'bg-brand text-brand-fg hover:bg-brand-hover',
    secondary: 'bg-surface text-fg border border-line hover:bg-surface-2',
    danger: 'bg-danger-soft text-danger hover:brightness-95',
    ghost: 'text-muted hover:text-fg hover:bg-surface-2',
};

export const Button = ({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...props }) => (
    <button
        type="button"
        disabled={disabled || loading}
        className={cx(
            'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
            size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
            variants[variant], className,
        )}
        {...props}
    >
        {loading ? <FiLoader className="animate-spin" /> : icon}
        {children}
    </button>
);

export const Card = ({ className, ...props }) => (
    <div className={cx('rounded-xl border border-line bg-surface', className)} {...props} />
);

export const Panel = ({ title, description, action, children, className, bodyClassName = 'p-5' }) => (
    <Card className={cx('min-w-0', className)}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div className="min-w-0">
                <h2 className="text-sm font-semibold">{title}</h2>
                {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
            </div>
            {action}
        </div>
        <div className={bodyClassName}>{children}</div>
    </Card>
);

export const Page = ({ title, description, actions, children }) => (
    <div className="mx-auto w-full max-w-[1800px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
                {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {actions}
        </div>
        {children}
    </div>
);

const tones = {
    neutral: 'bg-surface-2 text-muted',
    brand: 'bg-brand-soft text-brand',
    danger: 'bg-danger-soft text-danger',
    warning: 'bg-warning-soft text-warning',
    success: 'bg-success-soft text-success',
};

export const Badge = ({ tone = 'neutral', children }) => (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium', tones[tone])}>
        {children}
    </span>
);

export const Stat = ({ label, value, hint, tone }) => (
    <Card className="p-4 sm:p-5">
        <div className="text-xs font-medium text-muted">{label}</div>
        <div className={cx('mt-1.5 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl', tone === 'danger' && 'text-danger')}>{value}</div>
        {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </Card>
);

export const EmptyState = ({ icon, title, children, action }) => (
    <div className="flex flex-col items-center px-6 py-12 text-center">
        {icon && <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-surface-2 text-xl text-muted">{icon}</div>}
        <div className="text-sm font-medium">{title}</div>
        {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);

export const Loading = ({ label = 'Loading...' }) => (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted" role="status">
        <FiLoader className="animate-spin" /> {label}
    </div>
);

export const ErrorState = ({ message, onRetry }) => (
    <EmptyState title="Something went wrong" action={onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}>
        {message}
    </EmptyState>
);

export const inputClass =
    'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/70 focus:border-brand focus:outline-none disabled:opacity-60';

export const Field = ({ label, children }) => (
    <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
        {children}
    </label>
);

export const Modal = ({ title, subtitle, onClose, footer, children }) => {
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
            <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
                className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl border border-line bg-surface sm:rounded-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                    <div className="min-w-0">
                        <h2 className="font-semibold">{title}</h2>
                        {subtitle && <p className="mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
                    </div>
                    <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close"><FiX size={18} /></Button>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
                {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
            </div>
        </div>
    );
};

export const Segmented = ({ options, value, onChange }) => (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1">
        {options.map((o) => (
            <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={o.value === value}
                className={cx('whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    o.value === value ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>
                {o.label}
            </button>
        ))}
    </div>
);

/* Client-side pagination: const { visible, pager } = usePagination(items, 8) */
export function usePagination(items, perPage = 8) {
    const [wanted, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    const page = Math.min(wanted, pages);
    const visible = items.slice((page - 1) * perPage, page * perPage);
    const pager = pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-xs text-muted">
            <span>{(page - 1) * perPage + 1}-{Math.min(page * perPage, items.length)} of {items.length}</span>
            <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><FiChevronLeft /></Button>
                <span>Page {page} of {pages}</span>
                <Button variant="secondary" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)} aria-label="Next page"><FiChevronRight /></Button>
            </div>
        </div>
    );
    return { visible, pager };
}
