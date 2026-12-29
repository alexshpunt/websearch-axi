# websearch-axi

`websearch-axi` searches the web and pictures from the command line. It is made for coding agents: short text, no colors, no setup in the agent. The searches run on Google through [Serper](https://serper.dev).

The project follows the [AXI](https://axi.md/) pattern, as [linear-axi](https://github.com/alexshpunt/linear-axi).

## Install

You need Node.js 22 or newer.

```sh
npm install -g https://github.com/alexshpunt/websearch-axi/releases/latest/download/websearch-axi.tgz
```

Run the same command to update. To install from a checkout, run `npm install && npm link`.

## Key

Get a key at [serper.dev](https://serper.dev). Set it in `SERPER_API_KEY`, or write it to `~/.pi/agent/websearch.json`:

```json
{ "providers": [{ "provider": "serper", "apiKey": "..." }] }
```

The key of the file has priority. `WEBSEARCH_CONFIG` names a different file.

## Commands

```sh
websearch-axi "pi extension lifecycle" --limit 20
websearch-axi images "eiffel tower at night"
websearch-axi images --like screenshot.png
```

- `--limit` is the number of results, up to 100. Without it you get 10 pages or 30 pictures.
- `--json` prints the results as JSON.
- Operators of Google work in the words, such as `site:github.com` and `"exact words"`.
- The exit code is 1 for a failed search and 2 for a wrong call.

A program that brings this one can give it a name of its own in `WEBSEARCH_COMMAND`, such as `hc websearch`. The help and the errors show it.

Serper takes 1 credit for each 10 pages, 2 credits for each 100 pictures and 3 credits for a search by picture.

## A local picture goes to a public host

Serper can search only by a public address. `images --like FILE` uploads the file to [Litterbox](https://litterbox.catbox.moe), which deletes it after one hour. With the hash of a [Catbox](https://catbox.moe) account in `catboxUserhash` of the file or in `CATBOX_USERHASH`, the copy goes to this account, and the command deletes it after the search. Do not search by a private picture.
