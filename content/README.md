# The blog

Posts are the Markdown files in `content/blog`. On every push to `main`, Vercel runs `npm run build`, which turns them
into `/media/blog` and `/media/blog/<file name>`. Edit them in Pages CMS, a free visual editor, or directly on GitHub.

## Setup (once)

1. Merge this into `main`, so the editor finds `.pages.yml`.
2. The owner of the GitHub repo signs in at https://app.pagescms.org with GitHub and installs the Pages CMS app on this
   repo only.
3. Open the repo there and choose the `main` branch.
4. Invite writers from the Collaborators page, by email. They don't need a GitHub account.

## Authors

Each author is one file in `content/authors`: name, role, short bio, and optionally a photo, LinkedIn and X. Add them in
the editor under **Authors**, then pick them in a post's **Author** field. A change to a profile reaches all their posts.
The editor doesn't rename or delete authors, as their posts would lose their author and the build would stop.

## Writing

- **Add:** Blog posts → New entry. Turn **Draft** off and save to publish.
- **Edit:** open a post, change it, save.
- **Delete:** open the post's menu → Delete. To hide it instead, turn **Draft** on.

A save reaches the website once Vercel finishes deploying. If a change doesn't appear, look at the latest deployment in
Vercel: a post with missing details stops the build with its name and the reason, and the old site stays up.

- **Diagrams:** a code block marked `mermaid` is drawn as a diagram on the post (Mermaid is loaded from a CDN, only on
  posts that have one).
- The address comes from the file name, set from the title when the post is created. Changing the title later keeps the
  address; renaming the file breaks old links.
- Use Heading 2 for sections. They make the "On this page" list.
- Drafts are hidden from the website, but this repo is public, so anyone can read them on GitHub.
- To add a category, add it to `values` in `.pages.yml`.

## On your computer

`npm install` once, then `npm run dev` and open http://localhost:3000/media/blog. It looks as it will live and rebuilds as you edit;
drafts are listed at http://localhost:3000/media/blog/drafts (only here, never on the website).
