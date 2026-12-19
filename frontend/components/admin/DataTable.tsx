import type { ReactNode } from "react";

export function DataTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    // Scrolls sideways on phones instead of clipping the right-hand columns.
    <div className="mb-4 overflow-x-auto rounded-[14px] border border-line-admin bg-white">
      <table className="w-full min-w-[640px] border-collapse text-meta">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="whitespace-nowrap border-b border-line-admin px-2.5 py-2 text-left font-data text-caption uppercase tracking-wide text-grey"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Btn({
  children,
  variant = "view",
  onClick,
  disabled,
  title,
}: {
  children: ReactNode;
  variant?: "approve" | "reject" | "view";
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  const styles =
    variant === "approve"
      ? "bg-green text-white"
      : variant === "reject"
      ? "bg-white text-red border border-red"
      : "bg-paper text-ink";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded-[9px] px-3.5 py-2 text-caption font-semibold disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  );
}
