# rv-portfolio-matrix

My personal site, [rvs23.dev](https://rvs23.dev/): work, study and projects, with walkthroughs for the projects worth explaining.

![The home page: the name Rishav Sharma spelled in a field of katakana and digits, with work, study and projects listed by chapter below](docs/images/home.png)

## How it reads

The name is spelled by a field of random characters. None of them ever moves; each one only gets darker or paler, and light falls down the columns. Point at anything on the page and the field spells that instead.

Below it, everything is grouped by chapter: each job or degree, with the pet projects from that time. Click a line to read more. Tick **Timeline** to see the same things year by year, work on the left, projects and learning on the right.

A project with more to say links to a walkthrough: a page of its own, written in Markdown, with hand-drawn SVG figures.

## How it is made

The pages are static HTML, generated at build time from a handful of files:

```
content/
  timeline.json         The header, the links, and every dated entry
  projects/             One Markdown walkthrough per project page
  notes/                Dated notes (none yet: the first one makes the folder)
  figures/              SVG figures
  logos/  icons/        Organisation logos, and icons for the rest
portfolio/              The code that builds the pages, their styles and fonts
  client/               The little that runs in the browser
```

There is no framework and no backend. These pages load nothing from elsewhere except Cloudflare's visitor analytics. Everything can be read without JavaScript. The text is set in Alegreya Sans, the characters in M PLUS.

## Docs

- [docs/timeline.md](docs/timeline.md): add an entry, write a walkthrough, draw a figure, and how a page is generated.
- [docs/development.md](docs/development.md): setup, commands, tests, release modes and deployment.
- [docs/gotchas.md](docs/gotchas.md): what went wrong while building it, and how it was fixed.
- [docs/manual-tests.md](docs/manual-tests.md): what to look at before a release.

Licensed under the [MIT License](LICENSE). Fonts and icons keep their own licences, beside the files.

<sub>There is [another door](docs/matrix.md).</sub>
