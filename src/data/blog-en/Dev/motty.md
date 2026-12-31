---
title: "motty: Terminal, Files, and Tunnels — Finally in One Window"
pubDatetime: 2026-12-18T20:29:00+08:00
description: A desktop SSH client written in Go that packs the terminal, SFTP, port forwarding, VNC, and an AI assistant into a single window. A few design choices I appreciate, and the things it deliberately does not do.
category: Development
slug: motty
tags:
  - SSH
  - Developer Tools
  - Go
  - Terminal
---

My old routine for connecting to a server went like this: `ssh` in a terminal, open FileZilla when I needed to transfer a file, a second tab for `htop` when I wanted to check CPU usage, and on days when a service only listened on its own loopback address, configure a tunnel — which meant yet another window.

It was never hard, just fragmented. Once enough windows are open, part of your attention goes to remembering which window does what.

Then I found [motty](https://github.com/t8y2/motty), which takes this problem seriously; its [documentation](https://motty.page/zh/docs) is refreshingly straightforward, with no need to hunt down second-hand guides.

<!-- more -->

## What it actually is

In one sentence: a desktop SSH client that brings the terminal, an SFTP panel, port forwarding, remote desktop, and an AI assistant together in a single window.

What caught my eye was a technical choice — it is written in Go with Viva, **with no webview**. I don't especially hate Electron; I just don't want to run an entire browser engine for an SSH client. Seeing "no webview" made me want to look closer. The project was only started in October of this year, has passed four thousand stars, and is updated frequently.

## Three small details that won me over

The feature list is long, and I've grown numb to "we have everything" pitches. What convinced me the author had actually thought things through were these unassuming details.

**First, tunnels bind to loopback by default.** Local forwarding, remote forwarding, SOCKS5, and HTTP CONNECT are all supported, but rules must be saved and started explicitly, and a tunnel stops together with the SSH tab that owns it. Plenty of tools default to `0.0.0.0` for convenience — the moment the port opens, it's exposed to the whole LAN. motty treats "expose this or not" as a deliberate per-device decision, and I'm entirely on board with that default.

**Second, the file panel follows the terminal's directory.** Under bash and zsh, wherever you `cd` in the terminal, the adjacent SFTP panel follows; the reverse linkage also exists, though it is off by default and must be enabled in settings. It sounds minor until you use it — I used to re-navigate the path in my file tool every single time I uploaded something.

**Third, replacing a file never overwrites in place.** It uploads a temporary copy, verifies the prefix for resumable transfer, and only atomically renames once the sync is complete; if anything fails midway, the original file is intact. Details like this reveal whether a tool was built for real work.

## Compared with a few tools I use

Singling out strengths alone can sound like cheerleading, so here's a horizontal look at some common alternatives to put things in perspective.

| Tool | License / Price | UI foundation | Built-in VNC / RDP | AI assistant / MCP |
| --- | --- | --- | --- | --- |
| **motty** | Open source, free | Native Go, **no webview** | Both, tunnelable over SSH loopback | Ask / Agent + MCP, redaction before sending |
| Termius | Closed source, subscription (free tier) | Electron (with webview) | — | Has AI features |
| Xshell | Commercial (free for personal / educational use) | Native, Windows-focused | — | — |
| MobaXterm | Free edition + Pro | Windows-focused | VNC | — |
| FinalShell | Free + Pro | Java | — | — |
| Electerm / Tabby | Open source, free | Electron (with webview) | — | Depends on version / plugins |

A dash means I don't consider it a headline feature of that tool, not that the capability is strictly absent. Features and licensing change, so check the official site before installing.

Two differences stand out: **motty folds remote desktop, forwarding, and an AI assistant into one native window**, whereas most peers cover only one or two of those, or go the Electron route; and **it is among the few that treat MCP and terminal-context redaction as first-class features**. If you don't need any of that, Termius's cloud sync, MobaXterm's X server, and FinalShell's monitoring dashboard each have their own appeal — there's no reason to switch just for the sake of "having it all."

## On the AI assistant: restraint matters more than features

My first reaction to putting AI inside an SSH client was wariness: terminal content from a server goes to a model — what if a token shows up in a log?

motty separates **Ask** from **Agent**. Ask answers questions using the currently visible terminal as context; only Agent can execute commands in that terminal, with risk levels and confirmation gates, displaying the command as a marked-up line before running it. More importantly, terminal text is redacted before it reaches the model — key files, assignment statements, credentials embedded in URLs, and common token formats are stripped, and the model provider's key is stored in a vault.

It supports MCP. In Ask mode, if your request needs a tool, it asks whether to switch to Agent and only retries after you agree; that choice is then remembered. Long conversations keep a fixed budget of recent turns so context doesn't grow without bound, and hovering over the previous answer shows token usage.

Honestly, the design isn't radical, but every concern I would have raised has been thought of.

## What it doesn't do, stated plainly

I'm wary of "supports everything" marketing, and instead like projects that spell out their limits.

motty has a dedicated document listing what VNC and RDP do not yet support, and its release notes say plainly which platforms have been verified on real hardware. AUR packages and AppImage are not available yet, Linux packages are unsigned, and macOS / Windows signing depends on whether a certificate is available at release time. For unreliable networks it offers Mosh — the SSH host can attach the terminal to Mosh so the session survives switching between Wi-Fi, hotspots, and VPNs, with typed characters echoed locally first.

## Who it's for, and how to install

Installation is straightforward:

- macOS: `brew install --cask motty`
- Windows: `scoop bucket add t8y2 https://github.com/t8y2/scoop-bucket`, then `scoop install t8y2/motty`
- Other platforms: grab the matching package from Releases; there is also a browser edition you can start with a one-line Docker command on port 8090 — though I haven't tried that, so I won't judge it.

If you only have one or two servers, Xshell or your system terminal is plenty. But if you switch constantly between terminal, SFTP, and tunnels, or often need a remote desktop for a service that only listens on loopback, motty is worth ten minutes of your time. At the very least, it has thought through the question of "how many windows do I actually need to open?" from the ground up.
