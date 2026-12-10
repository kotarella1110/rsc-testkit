"use client";

import { useState } from "react";

export type Book = { title: string; year: number };

export function BookFilter({ books }: { books: Book[] }) {
  const [query, setQuery] = useState("");
  const [newestFirst, setNewestFirst] = useState(false);
  const shown = books
    .filter((book) => book.title.toLowerCase().includes(query.toLowerCase()))
    .toSorted((a, b) => (newestFirst ? b.year - a.year : a.year - b.year));
  return (
    <section>
      <input aria-label="Filter" value={query} onChange={(event) => setQuery(event.target.value)} />
      <button onClick={() => setNewestFirst(!newestFirst)}>
        {newestFirst ? "Oldest first" : "Newest first"}
      </button>
      <ul>
        {shown.map((book) => (
          <li key={book.title}>
            {book.title} ({book.year})
          </li>
        ))}
      </ul>
    </section>
  );
}
