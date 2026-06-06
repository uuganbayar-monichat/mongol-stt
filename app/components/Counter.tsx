"use client";

interface CounterProps {
  text: string;
}

export function Counter({ text }: CounterProps) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = text.length;
  const tokens = Math.ceil(chars / 4);

  return (
    <div className="flex gap-6 text-sm text-gray-400 px-1">
      <span><span className="text-gray-200 font-medium">{words}</span> үг</span>
      <span><span className="text-gray-200 font-medium">{chars}</span> тэмдэгт</span>
      <span><span className="text-gray-200 font-medium">{tokens}</span> токен</span>
    </div>
  );
}
