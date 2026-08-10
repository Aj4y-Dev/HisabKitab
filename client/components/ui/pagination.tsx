"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

/**
 * Shared pagination controls used across suppliers, customers, barcodes, expenses.
 */
export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-2 mt-4 pt-4 border-t border-border dark:border-dark-border">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="flex items-center justify-center w-8 h-8 rounded-lg border border-border dark:border-dark-border hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Previous page"
      >
        <ChevronLeft
          size={16}
          className="text-charcoal dark:text-dark-text"
        />
      </button>
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
        <button
          key={page}
          type="button"
          onClick={() => onPageChange(page)}
          className={`flex items-center justify-center w-8 h-8 rounded-lg text-xs font-semibold transition-colors ${
            page === currentPage
              ? "bg-steel-blue dark:bg-sky-accent text-white"
              : "border border-border dark:border-dark-border text-charcoal dark:text-dark-text hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
          }`}
        >
          {page}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="flex items-center justify-center w-8 h-8 rounded-lg border border-border dark:border-dark-border hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Next page"
      >
        <ChevronRight
          size={16}
          className="text-charcoal dark:text-dark-text"
        />
      </button>
    </div>
  );
}
