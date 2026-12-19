"use client";

import { useEffect, useState } from "react";
import { LuLoaderCircle, LuSearch, LuX } from "react-icons/lu";
import { getTrendingGifs, searchGifs } from "@/app/Api";

export default function GifPicker({ onSelect, onClose }) {
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const params = { limit: 24, lang: "vi" };
        const response = query.trim()
          ? await searchGifs({ ...params, q: query.trim() })
          : await getTrendingGifs(params);
        if (active) setGifs(Array.isArray(response?.data?.data) ? response.data.data : []);
      } catch {
        if (active) {
          setGifs([]);
          setError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim() ? 300 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2 dark:border-gray-700">
        <LuSearch className="h-4 w-4 flex-none text-gray-400" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm kiếm GIF..."
          aria-label="Tìm kiếm GIF"
          className="h-9 min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !p-0 !shadow-none !outline-none !ring-0 text-sm leading-5 text-gray-900 placeholder:text-gray-400 focus:!border-0 focus:!ring-0 dark:text-gray-100"
        />
        <span className="text-[10px] font-bold tracking-wide text-gray-400">GIPHY</span>
        <button type="button" onClick={onClose} aria-label="Đóng chọn GIF" className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
          <LuX className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-h-[150px] gap-2 overflow-x-auto p-3">
        {loading ? (
          <div className="flex w-full items-center justify-center text-gray-400"><LuLoaderCircle className="h-6 w-6 animate-spin" /></div>
        ) : error ? (
          <div className="flex w-full items-center justify-center text-center text-sm text-gray-500">Không thể tải GIF. Vui lòng thử lại.</div>
        ) : gifs.length === 0 ? (
          <div className="flex w-full items-center justify-center text-sm text-gray-500">Không tìm thấy GIF nào</div>
        ) : gifs.map((gif) => (
          <button
            key={gif.id}
            type="button"
            onClick={() => onSelect(gif)}
            title={gif.title || "Chọn GIF"}
            className="h-[126px] w-[150px] flex-none overflow-hidden rounded-lg bg-gray-100 transition hover:ring-2 hover:ring-primary-400 dark:bg-gray-800"
          >
            <img src={gif.preview_url} alt={gif.title || "GIF"} className="h-full w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
