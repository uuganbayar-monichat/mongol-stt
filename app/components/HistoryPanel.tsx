"use client";

export interface HistoryItem {
  id: string;
  text: string;
  date: string;
}

interface HistoryPanelProps {
  items: HistoryItem[];
  onLoad: (text: string) => void;
  onDelete: (id: string) => void;
}

export function HistoryPanel({ items, onLoad, onDelete }: HistoryPanelProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-gray-500 gap-2">
        <svg className="w-12 h-12 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p className="text-sm">Хадгалсан бичлэг алга</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 max-h-96 overflow-y-auto pr-1">
      {items.map((item) => (
        <div key={item.id} className="bg-gray-800 rounded-xl p-4 border border-gray-700 hover:border-gray-500 transition-colors">
          <p className="text-sm text-gray-300 line-clamp-2 mb-3">{item.text}</p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">{item.date}</span>
            <div className="flex gap-2">
              <button
                onClick={() => onLoad(item.text)}
                className="text-xs px-3 py-1 bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
              >
                Ачаалах
              </button>
              <button
                onClick={() => onDelete(item.id)}
                className="text-xs px-3 py-1 bg-gray-700 hover:bg-red-700 rounded-lg transition-colors"
              >
                Устгах
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
