"use client";

import { useId, type ReactNode } from "react";

/** Below md each row becomes a card, with the column name above each value.
 *  Unlayered CSS, so it overrides the cells' utility classes. */
function cardCss(id: string, columns: string[]) {
  const t = `[data-cards="${id}"]`;
  const labels = columns
    .map((c, i) => (i && c ? `${t} td:nth-child(${i + 1}):not([colspan])::before{content:${JSON.stringify(c)}}` : ""))
    .join("");
  return `@media (max-width:767px){
${t} table,${t} tbody,${t} tr,${t} td{display:block;width:100%;min-width:0}
${t} thead{display:none}
${t} tr{padding:8px 0;border-bottom:1px solid var(--color-line-admin)}
${t} tr:last-child{border-bottom:0}
${t} td{border:0;padding:5px 12px;text-align:left}
${t} td::before{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.04em;opacity:.55}
${t} td div.flex{flex-wrap:wrap}
${t} td a,${t} td button{display:inline-flex;align-items:center;justify-content:center;min-height:44px}
${t} tr{display:grid;grid-template-columns:1fr 1fr}
${t} td:first-child,${t} td:last-child,${t} td[colspan],${t} td[data-wide]{grid-column:1/-1}
${labels}}`;
}

export function DataTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div data-cards={id} className="mb-4 overflow-x-auto rounded-[14px] border border-line-admin bg-white">
      <style>{cardCss(id, columns)}</style>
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
