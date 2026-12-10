import { BookFilter, type Book } from "./BookFilter.tsx";

export async function BookList() {
  const response = await fetch("https://api.example.com/books");
  const books = (await response.json()) as Book[];
  return <BookFilter books={books} />;
}
