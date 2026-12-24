import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../services/api/AxiosClient';

interface State<T> {
  key: string;
  data: T | undefined;
  error: string | null;
}

/**
 * Gọi API khi component mở hoặc khi deps đổi; tự huỷ request cũ (AbortController).
 * - loading tính từ "kết quả có thuộc lần gọi hiện tại không" => không cần setState đồng bộ trong effect.
 * - Giữ dữ liệu cũ trong lúc tải lại để bảng không bị nháy trống.
 */
export function useApi<T>(fetcher: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<State<T>>({ key: '', data: undefined, error: null });
  const fetcherRef = useRef(fetcher);
  const key = `${JSON.stringify(deps)}#${tick}`;

  useEffect(() => { fetcherRef.current = fetcher; });

  useEffect(() => {
    const ctrl = new AbortController();
    fetcherRef.current(ctrl.signal)
      .then((data) => { if (!ctrl.signal.aborted) setState({ key, data, error: null }); })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setState((prev) => ({ key, data: prev.data, error: errorMessage(err) }));
      });
    return () => ctrl.abort();
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  /** Sửa dữ liệu tại chỗ (sau khi thêm/sửa/xoá) mà không cần tải lại */
  const mutate = useCallback((updater: (prev: T | undefined) => T | undefined) => {
    setState((prev) => ({ ...prev, data: updater(prev.data) }));
  }, []);

  return { data: state.data, error: state.key === key ? state.error : null, loading: state.key !== key, reload, mutate };
}
