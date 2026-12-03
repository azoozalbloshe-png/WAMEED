import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { direction, numberLocale, tr } from "../../i18n/runtime";

export type PageSize = 20 | 50 | 100;

type PaginationProps = {
  page: number;
  pageSize: PageSize;
  total: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSize) => void;
};

export default function Pagination({
  page,
  pageSize,
  total,
  loading = false,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const pages = Math.ceil(total / pageSize);
  const currentPage = Math.min(Math.max(page, 1), Math.max(pages, 1));
  const first = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const last = Math.min(currentPage * pageSize, total);
  const rtl = direction() === "rtl";
  const number = (value: number) => value.toLocaleString(numberLocale());

  const visiblePages: (number | "start-gap" | "end-gap")[] = [];

  if (pages <= 7) {
    for (let value = 1; value <= pages; value += 1) {
      visiblePages.push(value);
    }
  } else {
    const candidates = new Set<number>([
      1,
      pages,
      currentPage - 1,
      currentPage,
      currentPage + 1,
      currentPage - 2,
      currentPage + 2,
    ]);

    const sorted = [...candidates]
      .filter((value) => value >= 1 && value <= pages)
      .sort((a, b) => a - b);

    sorted.forEach((value, index) => {
      if (index > 0 && value - sorted[index - 1] > 1) {
        visiblePages.push(
          index === 1 ? "start-gap" : "end-gap",
        );
      }
      visiblePages.push(value);
    });
  }


  return (
    <div className="simple-pagination" dir={direction()}>
      <div className="simple-pagination-info">
        <span role="status">
          {tr("Showing")} {number(first)}–{number(last)} {tr("of")}{" "}
          {number(total)}
        </span>

        <label className="simple-pagination-size">
          <span>{tr("Records per page")}</span>
          <select
            value={pageSize}
            disabled={loading}
            onChange={(event) =>
              onPageSizeChange(Number(event.target.value) as PageSize)
            }
          >
            {[20, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      {pages > 1 && (
        <div className="simple-pagination-navigation">
          <button
            type="button"
            aria-label={tr("First")}
            title={tr("First")}
            disabled={loading || currentPage <= 1}
            onClick={() => onPageChange(1)}
          >
            {rtl ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
          </button>

          <button
            type="button"
            aria-label={tr("Previous")}
            title={tr("Previous")}
            disabled={loading || currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            {rtl ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>

          {visiblePages.map((item, index) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                aria-label={`${tr("Page")} ${number(item)}`}
                aria-current={item === currentPage ? "page" : undefined}
                disabled={loading || item === currentPage}
                onClick={() => onPageChange(item)}
              >
                {number(item)}
              </button>
            ) : (
              <span key={`${item}-${index}`} aria-hidden="true">
                …
              </span>
            ),
          )}

          <button
            type="button"
            aria-label={tr("Next")}
            title={tr("Next")}
            disabled={loading || currentPage >= pages}
            onClick={() => onPageChange(currentPage + 1)}
          >
            {rtl ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>

          <button
            type="button"
            aria-label={tr("Last")}
            title={tr("Last")}
            disabled={loading || currentPage >= pages}
            onClick={() => onPageChange(pages)}
          >
            {rtl ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}
          </button>
        </div>
      )}
    </div>
  );
}
