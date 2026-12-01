'use client'

import '../styles/globals.css'

/** The root layout itself failed: the last-resort page, with its own html and body. */
export default function GlobalError({ error, reset }: { readonly error: Error & { readonly digest?: string }; readonly reset: () => void }) {
  return (
    <html lang="en">
      <body className="bg-background text-on-surface font-sans antialiased">
        <main className="min-h-screen flex items-center justify-center p-6">
          <div className="w-full max-w-[480px] bg-white rounded-xl shadow-sm p-8 text-center flex flex-col items-center gap-3" role="alert">
            <h1 className="text-lg font-semibold">This page could not be loaded</h1>
            <p className="text-sm text-secondary">Something went wrong on our side, not in what you entered. Try again; if it keeps happening, tell support.{error.digest === undefined ? '' : ` Reference: ${error.digest}.`}</p>
            <button type="button" onClick={reset} className="h-11 px-4 rounded bg-primary text-on-primary font-semibold hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Try again</button>
          </div>
        </main>
      </body>
    </html>
  )
}
