import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { Post } from "../lib/api.ts";

const API = "https://api.example.com";

export const posts: Post[] = [
  {
    slug: "hello",
    title: "Hello Next.js",
    body: "The first post.",
    author: { name: "Ada", avatar: "https://images.example.com/ada.png" },
  },
  {
    slug: "testing",
    title: "Testing Server Components",
    body: "Render them on the server side.",
    author: { name: "Grace", avatar: "https://images.example.com/grace.png" },
  },
];

export const handlers = [
  http.get(`${API}/posts`, () => HttpResponse.json(posts)),
  http.get(`${API}/posts/:slug`, ({ params }) => {
    const post = posts.find((candidate) => candidate.slug === params.slug);
    return post ? HttpResponse.json(post) : new HttpResponse(null, { status: 404 });
  }),
  http.post(`${API}/events`, () => new HttpResponse(null, { status: 204 })),
];

export const server = setupServer(...handlers);
