import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

export function TableContainer({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto rounded-xl border border-border bg-card ${className}`}>
      {children}
    </div>
  );
}

export function Table({
  children,
  className = '',
  ...props
}: HTMLAttributes<HTMLTableElement>) {
  return (
    <table className={`w-full border-collapse text-left text-sm ${className}`} {...props}>
      {children}
    </table>
  );
}

export function TableHead({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <thead className={`border-b border-border bg-muted/70 text-xs font-semibold text-muted-foreground ${className}`}>
      {children}
    </thead>
  );
}

export function TableBody({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <tbody className={`divide-y divide-border ${className}`}>{children}</tbody>;
}

export function TableRow({
  children,
  className = '',
  ...props
}: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr className={`transition-colors hover:bg-muted/40 ${className}`} {...props}>
      {children}
    </tr>
  );
}

export function TableHeaderCell({
  children,
  align = 'left',
  className = '',
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }) {
  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <th className={`whitespace-nowrap px-4 py-3 font-semibold ${alignClass} ${className}`} {...props}>
      {children}
    </th>
  );
}

export function TableCell({
  children,
  align = 'left',
  numeric = false,
  className = '',
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & {
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
}) {
  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <td
      className={`px-4 py-3 text-ink ${alignClass} ${numeric ? 'tabular-nums' : ''} ${className}`}
      {...props}
    >
      {children}
    </td>
  );
}
