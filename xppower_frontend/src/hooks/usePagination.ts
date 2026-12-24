import { useState, useMemo } from 'react';

export function usePagination<T>(items: T[], initialItemsPerPage: number = 10) {
  const [requestedPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(initialItemsPerPage);

  const totalPages = Math.max(1, Math.ceil(items.length / itemsPerPage));
  // Tự động lùi trang nếu xoá hết dữ liệu ở trang cuối (tính khi render, không cần effect)
  const currentPage = Math.min(Math.max(requestedPage, 1), totalPages);
  const startIndex = (currentPage - 1) * itemsPerPage;

  const paginatedItems = useMemo(
    () => items.slice(startIndex, startIndex + itemsPerPage),
    [items, startIndex, itemsPerPage],
  );

  return {
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    paginatedItems,
    startIndex,
    totalPages,
    totalItems: items.length,
  };
}
