// Contador rojo de avisos pendientes. No pinta nada si no hay ninguno.
export default function PendingBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span
      title={`${count} ${label}`}
      className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold"
    >
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}
