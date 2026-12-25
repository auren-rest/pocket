"use client";
export default function AppError({ reset }: { reset: () => void }) {
  return (
    <div className="card"><h1 className="title">Your budget could not be loaded</h1>
      <p className="mt-2 mb-4 text-muted">Your data has not changed. If this is a new setup, check that the database migration has been applied.</p>
      <button className="btn-quiet" onClick={reset}>Try again</button></div>
  );
}
