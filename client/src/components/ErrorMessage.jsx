// A red error box with an optional "Try again" button (used when the backend does not answer)
export default function ErrorMessage({ message, onRetry }) {
  return (
    <div role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm flex flex-wrap items-center justify-between gap-2">
      <p className="flex-1 min-w-[12rem]">{message}</p>
      {onRetry && <button type="button" className="btn-outline text-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}
