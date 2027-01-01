# websearch-axi

`websearch-axi` searches the web and pictures from the command line. It is made for coding agents: short text, no colors, no setup in the agent. It works with the key of one or more search services.

The project follows the [AXI](https://axi.md/) pattern, as [linear-axi](https://github.com/alexshpunt/linear-axi).

## Install

You need Node.js 22 or newer.

```sh
npm install -g https://github.com/alexshpunt/websearch-axi/releases/latest/download/websearch-axi.tgz
```

Run the same command to update. To install from a checkout, run `npm install && npm link`.

## Services

| Service                                             | Pages         | Pictures by words | Similar pictures | Variable of the key |
| --------------------------------------------------- | ------------- | ----------------- | ---------------- | ------------------- |
| [Serper](https://serper.dev), the results of Google | yes           | yes               | yes              | `SERPER_API_KEY`    |
| [Brave](https://api-dashboard.search.brave.com)     | yes           | yes               | no               | `BRAVE_API_KEY`     |
| [Tavily](https://app.tavily.com)                    | yes, up to 20 | no                | no               | `TAVILY_API_KEY`    |
| [Exa](https://dashboard.exa.ai/api-keys)            | yes           | no                | no               | `EXA_API_KEY`       |
| [Parallel](https://platform.parallel.ai)            | yes           | no                | no               | `PARALLEL_API_KEY`  |

One key is sufficient. Set it in its variable, or write it to `~/.pi/agent/websearch.json`:

```json
{
  "providers": [
    { "provider": "serper", "apiKey": "..." },
    { "provider": "exa", "apiKey": "..." }
  ]
}
```

- The first service of the file does the searches. `"service": "exa"` in the file or `WEBSEARCH_SERVICE=exa` chooses a different one.
- If the chosen service has no pictures, the next service with pictures and a key does this search.
- A key of the environment has priority over the key in the file.
- `WEBSEARCH_CONFIG` names a different file.

## Commands

```sh
websearch-axi "pi extension lifecycle" --limit 20
websearch-axi images "eiffel tower at night"
websearch-axi images --like screenshot.png
```

- `--limit` is the number of results, up to 100. Without it you get 10 pages or 30 pictures.
- `--json` prints the results as JSON.
- With Serper, the operators of Google work in the words, such as `site:github.com` and `"exact words"`.
- The exit code is 1 for a failed search and 2 for a wrong call.

A program that brings this one can give it a name of its own in `WEBSEARCH_COMMAND`, such as `circus websearch`. The help and the errors show it. `WEBSEARCH_KEY_HINT` tells where the user adds a key there.

Serper takes 1 credit for each 10 pages, 2 credits for each 100 pictures and 3 credits for a search by picture.

## A local picture goes to a public host

The search for similar pictures needs a public address. `images --like FILE` uploads the file to [Litterbox](https://litterbox.catbox.moe), which deletes it after one hour. With the hash of a [Catbox](https://catbox.moe) account in `catboxUserhash` of the file or in `CATBOX_USERHASH`, the copy goes to this account, and the command deletes it after the search. Do not search by a private picture.
